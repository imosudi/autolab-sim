import { z } from 'zod';

/**
 * Supported network node roles within an AutoLab scenario.
 */
export const NodeTypeSchema = z.enum([
  'iot_sensor',
  'edge_gateway',
  'mqtt_broker',
  'cloud_server',
]);

export type NodeType = z.infer<typeof NodeTypeSchema>;

/**
 * Supported MQTT Quality of Service levels.
 * Note: QoS 2 is accepted by the schema so it can be explicitly rejected
 * by the validator and simulation engine in Phase 1.
 */
export const QoSSchema = z.union([
  z.literal(0),
  z.literal(1),
  z.literal(2),
]);

export type QoSLevel = z.infer<typeof QoSSchema>;

/**
 * Physical or logical link medium types.
 */
export const LinkMediumSchema = z.enum([
  'wifi',
  'ethernet',
  'cellular',
  'wan',
]);

export type LinkMedium = z.infer<typeof LinkMediumSchema>;

/**
 * 2D canvas coordinates for topology visualisations.
 */
export const PositionSchema = z.object({
  x: z.number().finite('Position x must be a finite number.'),
  y: z.number().finite('Position y must be a finite number.'),
});

export type Position = z.infer<typeof PositionSchema>;

/**
 * Network node configuration schema with node-type behavioural constraints.
 */
export const NetworkNodeSchema = z
  .object({
    id: z.string().trim().min(1, 'Node ID must be non-empty.'),
    label: z.string().trim().min(1, 'Node label must be non-empty.'),
    type: NodeTypeSchema,
    publishIntervalMs: z
      .number()
      .positive('Publish interval must be a positive number in milliseconds.')
      .nullish()
      .transform((v) => v ?? undefined),
    payloadBytes: z
      .number()
      .int('Payload size must be an integer.')
      .positive('Payload size must be positive.')
      .default(128),
    qos: QoSSchema.default(0),
    queueCapacity: z
      .number()
      .int('Queue capacity must be an integer.')
      .positive('Queue capacity must be positive.')
      .default(50),
    edgeFilterRatio: z
      .number()
      .min(0, 'Edge filter ratio must be at least 0.')
      .max(1, 'Edge filter ratio must not exceed 1.')
      .default(0),
    position: PositionSchema,
  })
  .superRefine((node, ctx) => {
    if (node.type !== 'iot_sensor' && node.publishIntervalMs !== undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['publishIntervalMs'],
        message: `Only iot_sensor nodes may configure publishIntervalMs (received on ${node.type} "${node.id}").`,
      });
    }

    if (node.type !== 'edge_gateway' && node.edgeFilterRatio > 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['edgeFilterRatio'],
        message: `Only edge_gateway nodes may apply edgeFilterRatio (received on ${node.type} "${node.id}").`,
      });
    }
  });

export type NetworkNode = z.infer<typeof NetworkNodeSchema>;

/**
 * Directional network link configuration schema.
 */
export const NetworkLinkSchema = z.object({
  id: z.string().trim().min(1, 'Link ID must be non-empty.'),
  source: z.string().trim().min(1, 'Source node ID must be non-empty.'),
  target: z.string().trim().min(1, 'Target node ID must be non-empty.'),
  medium: LinkMediumSchema,
  latencyMs: z
    .number()
    .min(0, 'Link latency must be non-negative.')
    .default(20),
  jitterMs: z
    .number()
    .min(0, 'Link jitter must be non-negative.')
    .default(5),
  packetLoss: z
    .number()
    .min(0, 'Packet loss probability must be at least 0.')
    .max(1, 'Packet loss probability must not exceed 1.')
    .default(0),
  bandwidthKbps: z
    .number()
    .positive('Link bandwidth must be positive.')
    .default(1000),
  up: z.boolean().default(true),
});

export type NetworkLink = z.infer<typeof NetworkLinkSchema>;

/**
 * Supported fault injection actions.
 */
export const FaultActionSchema = z.enum([
  'link_down',
  'link_up',
  'node_down',
  'node_up',
  'set_packet_loss',
  'set_latency',
  'set_bandwidth',
]);

export type FaultAction = z.infer<typeof FaultActionSchema>;

/**
 * Scheduled fault event configuration schema with action-specific value validation.
 */
export const ScheduledFaultSchema = z
  .object({
    id: z.string().trim().min(1, 'Fault ID must be non-empty.'),
    atTimeMs: z
      .number()
      .min(0, 'Fault timestamp must be non-negative.')
      .finite('Fault timestamp must be finite.'),
    targetId: z.string().trim().min(1, 'Fault target ID must be non-empty.'),
    action: FaultActionSchema,
    value: z
      .union([
        z.number().finite('Fault value must be finite.'),
        z.boolean(),
      ])
      .nullish()
      .transform((v) => (typeof v === 'number' ? v : undefined)),
  })
  .superRefine((fault, ctx) => {
    switch (fault.action) {
      case 'set_packet_loss': {
        if (fault.value === undefined) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['value'],
            message: 'Fault action "set_packet_loss" requires a numeric value between 0 and 1.',
          });
        } else if (fault.value < 0 || fault.value > 1) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['value'],
            message: `Packet loss value must be between 0 and 1 (received ${fault.value}).`,
          });
        }
        break;
      }
      case 'set_latency': {
        if (fault.value === undefined) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['value'],
            message: 'Fault action "set_latency" requires a non-negative numeric value.',
          });
        } else if (fault.value < 0) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['value'],
            message: `Latency value cannot be negative (received ${fault.value}).`,
          });
        }
        break;
      }
      case 'set_bandwidth': {
        if (fault.value === undefined) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['value'],
            message: 'Fault action "set_bandwidth" requires a positive numeric value.',
          });
        } else if (fault.value <= 0) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['value'],
            message: `Bandwidth value must be positive (received ${fault.value}).`,
          });
        }
        break;
      }
      case 'link_down':
      case 'link_up':
      case 'node_down':
      case 'node_up':
        break;
    }
  });

export type ScheduledFault = z.infer<typeof ScheduledFaultSchema>;

/**
 * Top-level AutoLab simulation scenario schema.
 */
export const ScenarioSchema = z.object({
  name: z.string().trim().min(1, 'Scenario name must be non-empty.'),
  description: z.string().default(''),
  durationSec: z
    .number()
    .positive('Simulation duration must be positive.')
    .default(60),
  seed: z
    .number()
    .int('Random seed must be an integer.')
    .default(42),
  nodes: z.array(NetworkNodeSchema),
  links: z.array(NetworkLinkSchema),
  faults: z.array(ScheduledFaultSchema).default([]),
});

export type Scenario = z.infer<typeof ScenarioSchema>;
export type ScenarioInput = z.input<typeof ScenarioSchema>;

