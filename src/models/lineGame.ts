/**
 * Each cell is 0 (empty), 1 (first player) or 2 (guest).
 */
export class LineGame {
  readonly gravity: boolean;
  readonly width: number;
  readonly height: number;
  readonly cells: number[];
  player = 1;
  result: number | null = null;

  constructor(gravity: boolean) {
    this.gravity = gravity;
    this.width = gravity ? 7 : 3;
    this.height = gravity ? 6 : 3;
    this.cells = new Array<number>(this.width * this.height).fill(0);
  }

  play(inputIndex: number): boolean {
    if (this.result !== null || inputIndex < 0 || inputIndex >= this.cells.length) {
      return false;
    }

    let index = inputIndex;
    if (this.gravity) {
      index = (this.height - 1) * this.width + (index % this.width);
      while (index >= 0 && this.cells[index] !== 0) {
        index -= this.width;
      }
    }

    if (index < 0 || this.cells[index] !== 0) {
      return false;
    }

    this.cells[index] = this.player;

    const directions: Array<[number, number]> = [
      [1, 0],
      [0, 1],
      [1, 1],
      [1, -1],
    ];

    for (const [dx, dy] of directions) {
      let count = 1;
      for (const step of [-1, 1]) {
        let col = (index % this.width) + step * dx;
        let row = Math.floor(index / this.width) + step * dy;
        while (
          col >= 0 &&
          col < this.width &&
          row >= 0 &&
          row < this.height &&
          this.cells[row * this.width + col] === this.player
        ) {
          count++;
          col += step * dx;
          row += step * dy;
        }
      }
      if (count >= (this.gravity ? 4 : 3)) {
        this.result = this.player;
        return true;
      }
    }

    if (!this.cells.includes(0)) {
      this.result = 0;
    } else {
      this.player = 3 - this.player;
    }
    return true;
  }

  clone(): LineGame {
    const copy = new LineGame(this.gravity);
    for (let i = 0; i < this.cells.length; i++) {
      copy.cells[i] = this.cells[i];
    }
    copy.player = this.player;
    copy.result = this.result;
    return copy;
  }
}
