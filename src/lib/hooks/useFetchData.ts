import { useEffect, useState } from "react";

/**
 * Hook para cargar datos desde una API.
 * Con `initial` (datos ya leídos en el servidor) no hace la petición: el HTML llega con el
 * contenido y la isla solo se hidrata, sin esperar a la API ni mover el layout.
 */
export function useFetchData<T>(endpoint: string, initial?: T[]) {
  const [data, setData] = useState<T[]>(initial ?? []);
  const [loading, setLoading] = useState(!initial);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (initial) return;
    async function loadData() {
      try {
        setLoading(true);
        const res = await fetch(endpoint);
        if (!res.ok) throw new Error(`Error cargando ${endpoint}`);
        const result = await res.json();
        setData(result);
      } catch (err) {
        console.error(err);
        setError(`No se pudieron cargar los datos de ${endpoint}.`);
      } finally {
        setLoading(false);
      }
    }

    loadData();
  }, [endpoint]);

  return { data, loading, error };
}
