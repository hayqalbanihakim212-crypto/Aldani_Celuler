import { useCallback, useEffect, useRef, useState } from "react";
import Header from "./components/Header";
import Katalog from "./pages/Katalog";
import { getProducts } from "./services/api";
import { ensureQxGuardLoaded } from "./security/qx";
import "./Storefront.css";
import "./App.css";
import "./Corporate.css";

// Tab kategori storefront -> nilai `type` di backend (boleh banyak, dipisah koma).
const CATEGORY_TYPES = {
  Android: "Android",
  iPhone: "iPhone",
  others: "Tablet,Aksesori,Sparepart",
};

export default function App() {
  const pageSize = 12;
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [filterPrice, setFilterPrice] = useState("all");
  const [category, setCategory] = useState("all");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const [totalProducts, setTotalProducts] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [interpreted, setInterpreted] = useState(null);
  const requestSequence = useRef(0);
  const loadMoreLock = useRef(false);

  const loadPage = useCallback(
    async ({
      pageNumber,
      filter,
      category: categoryKey = "all",
      search: query = "",
      append = false,
    }) => {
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
        if (CATEGORY_TYPES[categoryKey])
          filters.type = CATEGORY_TYPES[categoryKey];
        if (query) filters.search = query;
        const response = await getProducts(filters);
        if (requestId !== requestSequence.current) return;
        const rows = response.data || [];
        setProducts((current) => (append ? [...current, ...rows] : rows));
        setPage(pageNumber);
        setTotalProducts(Number(response.total) || 0);
        if (!append) setInterpreted(response.interpreted || null);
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
    },
    [],
  );

  // Background kota Medan hanya aktif di storefront (panel admin tidak terpengaruh).
  useEffect(() => {
    document.body.classList.add("store-bg");
    return () => document.body.classList.remove("store-bg");
  }, []);

  // Debounce pencarian supaya backend tidak dipanggil di setiap ketikan.
  useEffect(() => {
    const timer = window.setTimeout(() => setSearch(searchInput.trim()), 350);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    loadPage({ pageNumber: 1, filter: filterPrice, category, search });
  }, [filterPrice, category, search, loadPage]);

  useEffect(() => {
    ensureQxGuardLoaded().catch(() => {});
  }, []);

  const refreshProducts = useCallback(
    () => loadPage({ pageNumber: 1, filter: filterPrice, category, search }),
    [filterPrice, category, search, loadPage],
  );
  const loadMoreProducts = useCallback(() => {
    if (loadMoreLock.current || loadingMore || loading || !hasMore) return;
    loadMoreLock.current = true;
    loadPage({
      pageNumber: page + 1,
      filter: filterPrice,
      category,
      search,
      append: true,
    });
  }, [
    category,
    filterPrice,
    hasMore,
    loadPage,
    loading,
    loadingMore,
    page,
    search,
  ]);

  return (
    <div className="app-wrapper storefront">
      <div className="store-container">
        <Header search={searchInput} onSearchChange={setSearchInput} />
        <Katalog
          products={products}
          loading={loading}
          loadError={loadError}
          onRefresh={refreshProducts}
          onLoadMore={loadMoreProducts}
          filterPrice={filterPrice}
          onFilterPriceChange={setFilterPrice}
          category={category}
          onCategoryChange={setCategory}
          search={search}
          onClearSearch={() => setSearchInput("")}
          loadingMore={loadingMore}
          hasMore={hasMore}
          totalProducts={totalProducts}
          interpreted={interpreted}
        />
      </div>
    </div>
  );
}
