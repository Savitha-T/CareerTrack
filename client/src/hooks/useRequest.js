import { useCallback, useEffect, useState } from 'react';

export default function useRequest(request, dependencies = []) {
  const [data, setData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  const reload = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const result = await request();
      setData(result);
      return result;
    } catch (requestError) {
      setError(requestError);
      return null;
    } finally {
      setIsLoading(false);
    }
  // request is supplied with its data dependencies by each page.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, dependencies);

  useEffect(() => {
    reload();
  }, [reload]);

  return { data, setData, isLoading, error, setError, reload };
}
