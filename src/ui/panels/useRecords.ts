import { useEffect, useState } from "react";

/** Loads data when the panel opens; shows loading / error / empty states. */
export function useRecords<T>(load: () => Promise<T[]>) {
  const [items, setItems] = useState<T[] | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    load()
      .then(setItems)
      .catch((e) => {
        console.error(e);
        setError(true);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return { items, error };
}
