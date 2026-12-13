(() => {
  'use strict';

  const extensions = {
    'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif',
    'image/avif': 'avif', 'image/svg+xml': 'svg', 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov',
    'audio/mpeg': 'mp3', 'audio/wav': 'wav', 'audio/x-wav': 'wav', 'audio/mp4': 'm4a',
    'audio/aac': 'aac', 'audio/ogg': 'ogg', 'audio/flac': 'flac', 'audio/webm': 'webm'
  };
  function filename(title, kind, mime = '', url = '') {
    const slug = String(title || kind || 'creation').toLowerCase()
      .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 58) || 'creation';
    const suffix = url.split(/[?#]/)[0].match(/\.([a-z0-9]+)$/i)?.[1]?.toLowerCase();
    const ext = extensions[mime.split(';')[0].trim().toLowerCase()]
      || (Object.values(extensions).includes(suffix) ? suffix : null)
      || ({ video: 'mp4', audio: 'mp3' }[kind] || 'png');
    return 'fuseatelier-' + slug + '.' + ext;
  }

  function storedAsset(url) {
    return url.origin === 'https://rgbweaimkcndjznlazho.supabase.co'
      && url.pathname.startsWith('/storage/v1/object/public/avatars/');
  }

  function clickLink(url, name) {
    const link = document.createElement('a');
    link.href = url;
    if (name) link.download = name;
    else {
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
    }
    link.hidden = true;
    document.body.append(link);
    link.click();
    link.remove();
  }

  function nativeDownload(url, name) {
    url.searchParams.set('download', name);
    clickLink(url.href, name);
  }

  const openOnNextClick = new WeakMap();

  async function download({ url, title, kind, button, recover, preferRecovery = false, forceDownload = false, onStatus = () => {} }) {
    if (button?.disabled) return false;
    const label = button?.querySelector('span') || button;
    const original = label?.textContent || 'Download';
    let asset;
    try {
      asset = new URL(url, location.href);
      if (asset.protocol !== 'https:' && asset.origin !== location.origin) throw Error();
    } catch (_) {
      onStatus('This creation has no valid download link.');
      return false;
    }

    const canOpenInline = !forceDownload && !/\.svg$/i.test(asset.pathname);
    if (canOpenInline && button && openOnNextClick.get(button) === asset.href) {
      clickLink(asset.href);
      onStatus('Use the browser’s save or download option in the opened file.');
      return true;
    }

    const report = (message) => { if (label) label.textContent = message; };
    if (button) button.disabled = true;
    try {
      if (preferRecovery && recover && !storedAsset(asset)) {
        report('Preparing download…');
        try {
          const recovered = new URL(await recover());
          if (storedAsset(recovered)) asset = recovered;
        } catch (_) { /* Try the original image if storage recovery is unavailable. */ }
      }
      if (storedAsset(asset)) {
        nativeDownload(asset, filename(title, kind, '', asset.href));
      } else {
        report('Downloading…');
        let blob;
        try {
          const response = await fetch(asset.href, {
            credentials: 'omit', signal: AbortSignal.timeout(45000)
          });
          if (!response.ok) throw Error('Media unavailable.');
          blob = await response.blob();
          if (!blob.size || /^(text\/html|application\/json)\b/i.test(blob.type)) {
            throw Error('No media file returned.');
          }
        } catch (error) {
          if (!recover) throw error;
          report('Preparing download…');
          const recovered = new URL(await recover());
          if (!storedAsset(recovered)) throw error;
          nativeDownload(recovered, filename(title, kind, '', recovered.href));
        }
        if (blob) {
          const objectUrl = URL.createObjectURL(blob);
          try { clickLink(objectUrl, filename(title, kind, blob.type, asset.href)); }
          finally { setTimeout(() => URL.revokeObjectURL(objectUrl), 60000); }
        }
      }
      report('Download requested ✓');
      onStatus('');
      setTimeout(() => {
        if (label?.isConnected && label.textContent === 'Download requested ✓') report(original);
      }, 6000);
      return true;
    } catch (_) {
      if (!canOpenInline) {
        report('Try download again');
        onStatus('Could not download this file. Please try again.');
        return false;
      }
      if (button) openOnNextClick.set(button, asset.href);
      report('Open file to save');
      onStatus('This host blocked direct download. Tap Open file to save.');
      return false;
    } finally {
      if (button) button.disabled = false;
    }
  }

  window.FuseDownload = { download, filename };
})();
