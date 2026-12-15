// Power-of-two glyph texture atlas (2048 x 256 for 10 glyphs)
export function createGlyphAtlasTexture(
  gl: WebGLRenderingContext,
  glyphChars: string
): WebGLTexture | null {
  const atlasCanvas = document.createElement('canvas');
  atlasCanvas.width = 2048;
  atlasCanvas.height = 256;
  const atlasCtx = atlasCanvas.getContext('2d');

  if (atlasCtx) {
    atlasCtx.clearRect(0, 0, atlasCanvas.width, atlasCanvas.height);
    atlasCtx.fillStyle = '#ffffff';
    atlasCtx.font =
      '800 242px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
    atlasCtx.textAlign = 'center';
    atlasCtx.textBaseline = 'middle';

    const slotW = atlasCanvas.width / glyphChars.length;
    for (let i = 0; i < glyphChars.length; i++) {
      atlasCtx.save();
      atlasCtx.beginPath();
      atlasCtx.rect(i * slotW, 0, slotW, atlasCanvas.height);
      atlasCtx.clip();
      atlasCtx.translate((i + 0.5) * slotW, 130);
      atlasCtx.scale(1.24, 1.12);
      atlasCtx.fillText(glyphChars[i], 0, 0);
      atlasCtx.restore();
    }
  }

  const atlasTexture = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, atlasTexture);
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.RGBA,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    atlasCanvas
  );
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(
    gl.TEXTURE_2D,
    gl.TEXTURE_MIN_FILTER,
    gl.LINEAR_MIPMAP_LINEAR
  );
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.generateMipmap(gl.TEXTURE_2D);

  return atlasTexture;
}
