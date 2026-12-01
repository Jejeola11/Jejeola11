(() => {
  const previews = document.querySelectorAll('video[data-preview-src]');
  if (!('IntersectionObserver' in window) || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const observer = new IntersectionObserver(entries => {
    for (const { target: video, isIntersecting } of entries) {
      if (!isIntersecting) {
        video.pause();
        continue;
      }
      if (!video.hasAttribute('src')) video.src = video.dataset.previewSrc;
      video.play().catch(() => {});
    }
  }, { threshold: 0.15 });
  previews.forEach(video => observer.observe(video));
})();
