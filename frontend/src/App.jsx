import { useCallback, useEffect, useRef, useState } from "react";
import Header from "./components/Header";
import Katalog from "./pages/Katalog";
import { getProducts } from "./services/api";
import { ensureQxGuardLoaded } from "./security/qx";
import "./Storefront.css";
import "./App.css";

export default function App() {
  const pageSize = 12;
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [filterPrice, setFilterPrice] = useState("all");
  const [page, setPage] = useState(0);
  const [totalProducts, setTotalProducts] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const requestSequence = useRef(0);
  const loadMoreLock = useRef(false);

  const loadPage = useCallback(async ({ pageNumber, filter, append = false }) => {
    const requestId = ++requestSequence.current;
    if (append) setLoadingMore(true);
    else {
      loadMoreLock.current = false;
      setLoadingMore(false);
      setLoading(true);
      setLoadError("");
      setProducts([]);
      setPage(0);
    }

    try {
      const filters = { page: pageNumber, limit: pageSize };
      if (filter === "under-500") filters.max_price = 499999;
      if (filter === "under-1m") filters.max_price = 999999;
      if (filter === "over-1m") filters.min_price = 1000001;
      const response = await getProducts(filters);
      if (requestId !== requestSequence.current) return;
      const rows = response.data || [];
      setProducts((current) => append ? [...current, ...rows] : rows);
      setPage(pageNumber);
      setTotalProducts(Number(response.total) || 0);
      setHasMore(pageNumber * pageSize < (Number(response.total) || 0));
      setLoadError("");
    } catch (error) {
      if (requestId !== requestSequence.current) return;
      setLoadError(error.message || "Katalog belum dapat dimuat.");
    } finally {
      if (requestId === requestSequence.current) {
        if (append) {
          loadMoreLock.current = false;
          setLoadingMore(false);
        } else setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    loadPage({ pageNumber: 1, filter: filterPrice });
  }, [filterPrice, loadPage]);

  useEffect(() => {
    ensureQxGuardLoaded().catch(() => {});
  }, []);

  const refreshProducts = useCallback(
    () => loadPage({ pageNumber: 1, filter: filterPrice }),
    [filterPrice, loadPage],
  );
  const loadMoreProducts = useCallback(() => {
    if (loadMoreLock.current || loadingMore || loading || !hasMore) return;
    loadMoreLock.current = true;
    loadPage({ pageNumber: page + 1, filter: filterPrice, append: true });
  }, [filterPrice, hasMore, loadPage, loading, loadingMore, page]);

  return (
    <div className="app-wrapper storefront">
      <div className="store-container">
        <Header />
        <Katalog
          products={products}
          loading={loading}
          loadError={loadError}
          onRefresh={refreshProducts}
          onLoadMore={loadMoreProducts}
          filterPrice={filterPrice}
          onFilterPriceChange={setFilterPrice}
          loadingMore={loadingMore}
          hasMore={hasMore}
          totalProducts={totalProducts}
        />
      </div>
    </div>
  );
}
