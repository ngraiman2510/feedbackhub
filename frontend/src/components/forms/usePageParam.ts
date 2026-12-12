import { useSearchParams } from 'react-router-dom';

/** The page number of a list, kept in the URL so it survives a refresh. */
export function usePageParam(): [page: number, setPage: (page: number) => void] {
  const [params, setParams] = useSearchParams();
  const value = Number(params.get('page'));
  const setPage = (page: number) => {
    setParams(page > 1 ? { page: String(page) } : {});
    window.scrollTo({ top: 0 });
  };
  return [Number.isSafeInteger(value) && value > 0 ? value : 1, setPage];
}
