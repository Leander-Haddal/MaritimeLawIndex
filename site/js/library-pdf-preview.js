let pdfPreview;

function pdfHighlightKey(doc, tags) {
  return JSON.stringify([doc?.pdf, tags]);
}

function discardStalePdfPreview(doc, tags) {
  if (!pdfPreview || pdfPreview.key === pdfHighlightKey(doc, tags)) return;
  pdfPreview.controller.abort();
  if (pdfPreview.url) URL.revokeObjectURL(pdfPreview.url);
  pdfPreview = null;
}

function preparePdfPreview(doc, tags) {
  discardStalePdfPreview(doc, tags);
  if (pdfPreview) return pdfPreview;
  const preview = {key:pdfHighlightKey(doc, tags), controller:new AbortController()};
  const {signal} = preview.controller;
  preview.promise = import('./library-pdf-highlights.js')
    .then(({highlightPdfTags}) => highlightPdfTags(doc.pdf, tags, signal))
    .then(bytes => {
      if (!bytes || signal.aborted) return null;
      preview.url = URL.createObjectURL(new Blob([bytes], {type:'application/pdf'}));
      return preview.url;
    }).catch(() => null);
  pdfPreview = preview;
  return preview;
}

function pdfViewerUrl(url, page) {
  return url + '#' + (page ? 'page=' + page + '&' : '') + 'view=FitH&navpanes=0';
}

function renderEditionPdf(doc, tags, page) {
  const frame = element('iframe', 'pdf-frame');
  frame.title = doc.filename + ' · original PDF';
  frame.setAttribute('scrolling', 'no');
  frame.dataset.highlightKey = pdfHighlightKey(doc, tags);
  function showPdf(url) {
    frame.removeAttribute('aria-busy');
    frame.src = pdfViewerUrl(url ?? doc.pdf, page);
  }
  if (!tags.length) showPdf(null);
  else {
    const preview = preparePdfPreview(doc, tags);
    if (preview.url) showPdf(preview.url);
    else {
      frame.setAttribute('aria-busy', 'true');
      preview.promise.then(url => {
        if (frame.isConnected) showPdf(url);
      });
    }
  }
  return frame;
}
