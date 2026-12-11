import { useCallback, useEffect, useState } from "react";
import { getBanners } from "../services/api";

const AUTO_MS = 5000;

export default function BannerSlider() {
  const [banners, setBanners] = useState([]);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    let cancelled = false;
    getBanners()
      .then((res) => { if (!cancelled) setBanners(Array.isArray(res.data) ? res.data : []); })
      .catch(() => { if (!cancelled) setBanners([]); });
    return () => { cancelled = true; };
  }, []);

  const count = banners.length;
  const go = useCallback((next) => setIndex(count ? (next + count) % count : 0), [count]);

  useEffect(() => {
    if (count < 2 || paused) return undefined;
    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduceMotion) return undefined;
    const timer = window.setInterval(() => setIndex((current) => (current + 1) % count), AUTO_MS);
    return () => window.clearInterval(timer);
  }, [count, paused]);

  if (!count) return null;

  return (
    <section
      className="banner-slider"
      aria-roledescription="carousel"
      aria-label="Promo dan iklan toko"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <div className="banner-track" style={{ transform: `translateX(-${index * 100}%)` }}>
        {banners.map((banner, i) => {
          const picture = (
            <img
              src={banner.image_url}
              alt={banner.title || `Banner ${i + 1}`}
              loading={i === 0 ? "eager" : "lazy"}
              decoding="async"
            />
          );
          return (
            <div className="banner-slide" key={banner.id} aria-hidden={i !== index} role="group" aria-label={`${i + 1} dari ${count}`}>
              {banner.link_url ? (
                <a href={banner.link_url} target="_blank" rel="noreferrer noopener" tabIndex={i === index ? 0 : -1}>{picture}</a>
              ) : picture}
              {banner.title && <span className="banner-caption">{banner.title}</span>}
            </div>
          );
        })}
      </div>

      {count > 1 && (
        <>
          <button type="button" className="banner-arrow banner-prev" onClick={() => go(index - 1)} aria-label="Banner sebelumnya">‹</button>
          <button type="button" className="banner-arrow banner-next" onClick={() => go(index + 1)} aria-label="Banner berikutnya">›</button>
          <div className="banner-dots" role="tablist" aria-label="Pilih banner">
            {banners.map((banner, i) => (
              <button
                key={banner.id}
                type="button"
                role="tab"
                aria-selected={i === index}
                aria-label={`Banner ${i + 1}`}
                className={i === index ? "active" : ""}
                onClick={() => go(i)}
              />
            ))}
          </div>
        </>
      )}
    </section>
  );
}
