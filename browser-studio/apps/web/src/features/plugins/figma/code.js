// Adapted from figma/plugin-samples (barchart, png-crop and invert-image).
// Copyright (c) 2021 Figma. MIT license in LICENSE-figma-samples.md.
figma.showUI(__html__, { width: 350, height: 500, themeColors: true });

function target() {
  const selection = figma.currentPage.selection;
  const node = selection.length === 1 && selection[0];
  const box = node && node.absoluteRenderBounds;
  if (!box || box.width <= 0 || box.height <= 0 || typeof node.exportAsync !== 'function') return null;
  return { node, box };
}

function reportSelection() {
  const selected = target();
  figma.ui.postMessage({
    type: 'selection',
    page: figma.currentPage.id,
    id: selected ? selected.node.id : null,
    name: selected ? selected.node.name : '',
  });
}
figma.on('selectionchange', reportSelection);
figma.on('currentpagechange', reportSelection);

function checkTarget(request) {
  const selected = target();
  const centered = request.type === 'insert' && request.position === 'center';
  if (figma.currentPage.id !== request.page ||
      (!centered && (!selected || request.id !== selected.node.id))) {
    throw new Error('The page or selection changed. Review the selection and try again.');
  }
  return selected;
}

async function exportSelection(request) {
  const selected = checkTarget(request);
  const box = selected.box;
  const scale = Math.min(1, 4096 / Math.max(box.width, box.height));
  const bytes = await selected.node.exportAsync({
    format: 'PNG', contentsOnly: true, constraint: { type: 'SCALE', value: scale },
  });
  checkTarget(request);
  figma.ui.postMessage({ type: 'png', bytes, name: selected.node.name, scaled: scale < 1 });
}

async function insertLayer(request) {
  checkTarget(request);
  if (!['center', 'over', 'beside'].includes(request.position)) throw new Error('Choose a position and try again.');
  const image = figma.createImage(request.bytes);
  const size = await image.getSizeAsync();
  if (Math.max(size.width, size.height) > 4096) throw new Error('Resize the PNG to 4096 pixels or less per side.');
  // The user can change pages or select another object while Figma decodes the file.
  const selected = checkTarget(request);
  const box = request.position === 'center' ? null : selected.box;
  const over = request.position === 'over';
  const width = box ? box.width : size.width;
  const height = over ? box.height : width * size.height / size.width;

  // Page coordinates allow placements beside a nested frame without changing its auto layout.
  const previousSelection = figma.currentPage.selection;
  const layer = figma.createRectangle();
  try {
    layer.name = request.name.trim() || 'Studio picture';
    layer.resize(width, height);
    layer.x = box ? box.x + (over ? 0 : box.width + 24) : figma.viewport.center.x - width / 2;
    layer.y = box ? box.y : figma.viewport.center.y - height / 2;
    layer.fills = [{ type: 'IMAGE', imageHash: image.hash, scaleMode: 'FIT' }];
    figma.currentPage.selection = [layer];
    figma.viewport.scrollAndZoomIntoView([layer]);
    figma.commitUndo();
  } catch (error) {
    layer.remove();
    figma.currentPage.selection = previousSelection;
    throw error;
  }
  figma.ui.postMessage({ type: 'added', name: layer.name });
}

let busy = false;
figma.ui.onmessage = async (request) => {
  if (request.type === 'ready') return reportSelection();
  if (busy) return;
  busy = true;
  try {
    if (request.type === 'export') await exportSelection(request);
    if (request.type === 'insert') await insertLayer(request);
  } catch (error) {
    figma.ui.postMessage({ type: 'error', message: String(error.message || error) });
    reportSelection();
  } finally {
    busy = false;
  }
};
