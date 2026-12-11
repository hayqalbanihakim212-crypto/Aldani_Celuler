import ProductCard from "../../components/ProductCard";

export default function ProductPreview({ product }) {
  return (
    <div className="app-wrapper storefront admin-preview-store">
      <ProductCard item={product} preview />
    </div>
  );
}
