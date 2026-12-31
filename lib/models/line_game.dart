/// Each cell is 0 (empty), 1 (first player) or 2 (guest).
class LineGame {
  final bool gravity;
  int get width => gravity ? 7 : 3;
  int get height => gravity ? 6 : 3;
  late final cells = List.filled(width * height, 0);
  int player = 1;
  int? result;
  LineGame(this.gravity);
  bool play(int index) {
    if (result != null || index < 0 || index >= cells.length) return false;
    if (gravity) {
      index = (height - 1) * width + index % width;
      while (index >= 0 && cells[index] != 0) {
        index -= width;
      }
    }
    if (index < 0 || cells[index] != 0) return false;
    cells[index] = player;
    for (final (x, y) in [(1, 0), (0, 1), (1, 1), (1, -1)]) {
      int count = 1;
      for (final step in [-1, 1]) {
        var col = index % width + step * x, row = index ~/ width + step * y;
        while (col >= 0 &&
            col < width &&
            row >= 0 &&
            row < height &&
            cells[row * width + col] == player) {
          count++;
          col += step * x;
          row += step * y;
        }
      }
      if (count >= (gravity ? 4 : 3)) {
        result = player;
        return true;
      }
    }
    if (!cells.contains(0)) {
      result = 0;
    } else {
      player = 3 - player;
    }
    return true;
  }
}
