import { useQuery } from "@tanstack/react-query";
import { getReviewsByProduct } from "../../services/apiReviews";
import { useParams, useSearchParams } from "react-router-dom";

export function useReviews() {
  const params = useParams();
  const [searchParams] = useSearchParams();

  const { data, isPending, error, refetch, isFetching } = useQuery({
    queryKey: ["review", params.prodId, searchParams.toString()],
    queryFn: () => getReviewsByProduct(params.prodId, searchParams.toString()),
    retry: 1,
  });

  return { data, isPending, error, refetch, isFetching };
}
