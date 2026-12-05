(() => {
  'use strict';
  window.uploadFuseCreateReference = async (file, session, purpose) => {
    if (!session?.access_token) throw new Error('Please sign in to upload.');
    const extension = file.name?.split('.').pop()?.toLowerCase();
    let ticketResponse;
    try {
      ticketResponse = await fetch('/api/remix-generate', {
        method: 'POST',
        credentials: 'omit',
        headers: { Authorization: 'Bearer ' + session.access_token, 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'upload-ticket', purpose, extension }),
        signal: AbortSignal.timeout(20000)
      });
    } catch (error) {
      if (purpose === 'page') throw error;
      return uploadDirect(file, session);
    }
    if (purpose !== 'page' && (ticketResponse.status === 403 || ticketResponse.status >= 500)) {
      return uploadDirect(file, session);
    }
    const ticket = await ticketResponse.json().catch(() => null);
    if (!ticketResponse.ok || !ticket?.uploadUrl || !ticket.publicUrl) {
      throw new Error(ticket?.error || 'Could not prepare the reference upload (HTTP ' + ticketResponse.status + ').');
    }
    let response;
    try {
      response = await fetch(ticket.uploadUrl, {
        method: 'PUT',
        credentials: 'omit',
        headers: { 'Content-Type': file.type || 'application/octet-stream' },
        body: file,
        signal: AbortSignal.timeout(file.type.startsWith('image/') ? 60000 : 120000)
      });
    } catch {
      if (purpose !== 'page') return uploadDirect(file, session);
      throw new Error('The reference upload was interrupted. Please retry.');
    }
    if (purpose !== 'page' && (response.status === 403 || response.status >= 500)) {
      return uploadDirect(file, session);
    }
    if (!response.ok) throw new Error('Reference upload failed (HTTP ' + response.status + ').');
    return ticket.publicUrl;
  };
  async function uploadDirect(file, session) {
    if (!session.user?.id) throw new Error('Please sign in again to upload your reference.');
    const client = await window.Fuse.client();
    const extension = file.name?.match(/\.([a-z0-9]{1,8})$/i)?.[1]?.toLowerCase()
      || ({ 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' })[file.type] || 'bin';
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    const id = Array.from(bytes, value => value.toString(16).padStart(2, '0')).join('');
    const path = session.user.id + '/create-assets/' + id + '.' + extension;
    const publicUrl = client.storage.from('avatars').getPublicUrl(path).data.publicUrl;
    const url = new URL(publicUrl);
    url.pathname = url.pathname.replace('/object/public/', '/object/');
    const response = await fetch(url, {
      method: 'POST',
      credentials: 'omit',
      headers: {
        Authorization: 'Bearer ' + session.access_token,
        apikey: client.supabaseKey,
        'Content-Type': file.type || 'application/octet-stream',
        'x-upsert': 'false'
      },
      body: file,
      signal: AbortSignal.timeout(file.type.startsWith('image/') ? 45000 : 120000)
    }).catch(() => { throw new Error('The reference upload was interrupted. Please retry.'); });
    if (!response.ok) throw new Error('Could not save the reference (HTTP ' + response.status + ').');
    return publicUrl;
  }
})();
