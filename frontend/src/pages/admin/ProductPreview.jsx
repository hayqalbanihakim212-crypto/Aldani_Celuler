import PropertyCard from "../../components/PropertyCard";

export default function ProductPreview({ product }) {
  return (
    <div className="app-wrapper storefront admin-preview-store">
      <PropertyCard item={product} preview />
    </div>
  );
}
