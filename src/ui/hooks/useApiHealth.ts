import { useEffect } from 'react';
import { useSimStore } from '../../store/useSimStore';

/**
 * Checks `/api/health` on mount without interrupting simulation execution.
 */
export function useApiHealth() {
  const apiStatus = useSimStore((s) => s.apiStatus);
  const apiModel = useSimStore((s) => s.apiModel);
  const checkApiHealth = useSimStore((s) => s.checkApiHealth);

  useEffect(() => {
    void checkApiHealth();
  }, [checkApiHealth]);

  return { apiStatus, apiModel, refreshHealth: checkApiHealth };
}

