import type { FaultAction, QoSLevel } from './schema';

/**
 * Deterministic pseudo-random number generator interface.
 * Every stochastic decision in the simulation engine must use an instance of PRNG.
 */
export interface PRNG {
  /** Returns a uniform pseudo-random floating-point number in [0, 1). */
  next(): number;
  /** Returns true with the given probability in [0, 1]. */
  chance(probability: number): boolean;
}

/**
 * Creates a seeded Mulberry32 pseudo-random number generator.
 *
 * Mulberry32 is a fast 32-bit state PRNG with good statistical distribution for
 * discrete-event simulation. State is encapsulated within the returned closure,
 * ensuring independent simulation runs never share generator state.
 */
export function createPRNG(seed: number): PRNG {
  let state = seed >>> 0;

  const next = (): number => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  const chance = (probability: number): boolean => {
    if (probability <= 0) {
      return false;
    }
    if (probability >= 1) {
      return true;
    }
    return next() < probability;
  };

  return { next, chance };
}

/**
 * Exhaustive set of discrete-event types processed by the AutoLab engine.
 */
export type SimEventType =
  | 'PUBLISH'
  | 'TRANSMIT_START'
  | 'ARRIVE'
  | 'ACK'
  | 'RETRANSMIT'
  | 'FAULT';

export interface PublishEventPayload {
  packetId: string;
  sourceNodeId: string;
  payloadBytes: number;
  qos: Exclude<QoSLevel, 2>;
}

export interface TransmitStartEventPayload {
  packetId: string;
  linkId: string;
  fromNodeId: string;
  toNodeId: string;
  originNodeId: string;
  destinationNodeId: string;
  payloadBytes: number;
  qos: Exclude<QoSLevel, 2>;
  attempt: number;
  isAck: boolean;
  ackForPacketId?: string;
  generatedAtMs: number;
}

export interface ArriveEventPayload {
  packetId: string;
  linkId: string;
  fromNodeId: string;
  toNodeId: string;
  originNodeId: string;
  destinationNodeId: string;
  payloadBytes: number;
  qos: Exclude<QoSLevel, 2>;
  attempt: number;
  isAck: boolean;
  ackForPacketId?: string;
  generatedAtMs: number;
  droppedInTransit: boolean;
}

export interface AckEventPayload {
  packetId: string;
  ackPacketId: string;
  sourceNodeId: string;
  destinationNodeId: string;
  attempt: number;
}

export interface RetransmitEventPayload {
  packetId: string;
  sourceNodeId: string;
  payloadBytes: number;
  attempt: number;
  generatedAtMs: number;
}

export interface FaultEventPayload {
  faultId: string;
  targetId: string;
  action: FaultAction;
  value?: number;
}

export type SimEventPayload =
  | PublishEventPayload
  | TransmitStartEventPayload
  | ArriveEventPayload
  | AckEventPayload
  | RetransmitEventPayload
  | FaultEventPayload;

export type SimEvent =
  | { timeMs: number; seq: number; type: 'PUBLISH'; payload: PublishEventPayload }
  | { timeMs: number; seq: number; type: 'TRANSMIT_START'; payload: TransmitStartEventPayload }
  | { timeMs: number; seq: number; type: 'ARRIVE'; payload: ArriveEventPayload }
  | { timeMs: number; seq: number; type: 'ACK'; payload: AckEventPayload }
  | { timeMs: number; seq: number; type: 'RETRANSMIT'; payload: RetransmitEventPayload }
  | { timeMs: number; seq: number; type: 'FAULT'; payload: FaultEventPayload };

export type NewSimEvent =
  | { timeMs: number; type: 'PUBLISH'; payload: PublishEventPayload }
  | { timeMs: number; type: 'TRANSMIT_START'; payload: TransmitStartEventPayload }
  | { timeMs: number; type: 'ARRIVE'; payload: ArriveEventPayload }
  | { timeMs: number; type: 'ACK'; payload: AckEventPayload }
  | { timeMs: number; type: 'RETRANSMIT'; payload: RetransmitEventPayload }
  | { timeMs: number; type: 'FAULT'; payload: FaultEventPayload };

/**
 * Compares two simulation events by timestamp, then monotonically increasing sequence number.
 */
function compareEvents(a: SimEvent, b: SimEvent): number {
  if (a.timeMs !== b.timeMs) {
    return a.timeMs - b.timeMs;
  }
  return a.seq - b.seq;
}

/**
 * Binary min-heap priority queue providing O(log n) insertion/removal,
 * O(1) peek, and deterministic (timeMs, seq) ordering.
 */
export class EventQueue {
  private readonly heap: SimEvent[] = [];
  private nextSeq = 0;

  /** Current number of queued events. */
  get size(): number {
    return this.heap.length;
  }

  /** Returns true when the queue contains no events. */
  isEmpty(): boolean {
    return this.heap.length === 0;
  }

  /** Returns the next chronological event without removing it (O(1)). */
  peek(): SimEvent | undefined {
    return this.heap[0];
  }

  /**
   * Inserts a new event into the priority queue (O(log n)).
   * Rejects negative, non-finite, or non-integer timestamps.
   */
  push(eventInput: NewSimEvent): SimEvent {
    if (
      !Number.isFinite(eventInput.timeMs) ||
      !Number.isInteger(eventInput.timeMs) ||
      eventInput.timeMs < 0
    ) {
      throw new Error(
        `Invalid event timestamp: ${String(eventInput.timeMs)}. Timestamps must be non-negative integer milliseconds.`,
      );
    }

    const event = {
      timeMs: eventInput.timeMs,
      seq: this.nextSeq++,
      type: eventInput.type,
      payload: eventInput.payload,
    } as SimEvent;

    this.heap.push(event);
    this.siftUp(this.heap.length - 1);
    return event;
  }

  /**
   * Removes and returns the earliest event in deterministic order (O(log n)).
   */
  pop(): SimEvent | undefined {
    if (this.heap.length === 0) {
      return undefined;
    }
    const top = this.heap[0];
    const last = this.heap.pop();
    if (this.heap.length > 0 && last !== undefined) {
      this.heap[0] = last;
      this.siftDown(0);
    }
    return top;
  }

  private siftUp(index: number): void {
    let idx = index;
    while (idx > 0) {
      const parentIdx = (idx - 1) >> 1;
      if (compareEvents(this.heap[idx], this.heap[parentIdx]) < 0) {
        const tmp = this.heap[idx];
        this.heap[idx] = this.heap[parentIdx];
        this.heap[parentIdx] = tmp;
        idx = parentIdx;
      } else {
        break;
      }
    }
  }

  private siftDown(index: number): void {
    let idx = index;
    const length = this.heap.length;

    while (true) {
      const left = idx * 2 + 1;
      const right = left + 1;
      let smallest = idx;

      if (left < length && compareEvents(this.heap[left], this.heap[smallest]) < 0) {
        smallest = left;
      }
      if (right < length && compareEvents(this.heap[right], this.heap[smallest]) < 0) {
        smallest = right;
      }
      if (smallest === idx) {
        break;
      }

      const tmp = this.heap[idx];
      this.heap[idx] = this.heap[smallest];
      this.heap[smallest] = tmp;
      idx = smallest;
    }
  }
}

