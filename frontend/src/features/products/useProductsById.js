import { useQuery, keepPreviousData } from "@tanstack/react-query";
import { getProductsById } from "../../services/apiProducts";

export function useProductsById(ids = [], enabled = true) {
  const { data, isPending, isPlaceholderData, error } = useQuery({
    queryKey: ["product", "by-ids", ids],
    queryFn: () => getProductsById(ids),
    placeholderData: keepPreviousData,
    retry: 1,
    enabled,
  });

  return { data, isPending, isPlaceholderData, error };
}
