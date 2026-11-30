(() => {
  'use strict';
  window.uploadFuseCreateReference = async (file, session, purpose) => {
    if (!session?.access_token) throw new Error('Please sign in to upload.');
    const extension = file.name?.split('.').pop()?.toLowerCase();
    const ticketResponse = await fetch('/api/remix-generate', {
      method: 'POST',
      credentials: 'omit',
      headers: { Authorization: 'Bearer ' + session.access_token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'upload-ticket', purpose, extension }),
      signal: AbortSignal.timeout(20000)
    });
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
        signal: AbortSignal.timeout(120000)
      });
    } catch {
      throw new Error('The reference upload was interrupted. Please retry.');
    }
    if (!response.ok) throw new Error('Reference upload failed (HTTP ' + response.status + ').');
    return ticket.publicUrl;
  };
})();
