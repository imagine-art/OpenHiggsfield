/** mp4-muxer's StreamTarget can seek backward to finish the MP4 header. Store
 * its chunks as immutable Blob parts, never as a second file-sized JS array. */
export class MovieParts {
  private data: Blob[] = [];
  private size = 0;
  write(bytes: Uint8Array, position: number) {
    const part = new Blob([bytes as Uint8Array<ArrayBuffer>]);
    if (position === this.size) {
      this.data.push(part);
      this.size += part.size;
      return;
    }
    if (!Number.isSafeInteger(position) || position < 0 || position > this.size)
      throw Error('The movie could not be written in order. Please retry.');
    const previous = new Blob(this.data);
    this.data = [previous.slice(0, position), part, previous.slice(position + part.size)];
    this.size = Math.max(this.size, position + part.size);
  }
  finish() {
    if (!this.size) throw Error('No video frames could be saved. Try a different format.');
    return new Blob(this.data, { type: 'video/mp4' });
  }
}
