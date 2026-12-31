import 'package:chess/chess.dart' as ch;
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../services/store.dart';
import '../widgets/common.dart';
import '../models/line_game.dart';

const games = ['Chess', 'Connect 4', 'Tic-Tac-Toe'];

class Arena extends StatefulWidget {
  const Arena({super.key});
  @override
  State<Arena> createState() => _ArenaState();
}

class _ArenaState extends State<Arena> {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted && context.read<Store>().player.isEmpty) edit();
    });
  }

  Future<void> edit() async {
    final s = context.read<Store>();
    var name = s.player;
    final key = GlobalKey<FormState>();
    final id = await showDialog<String>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Your Arena ID'),
        content: Form(
          key: key,
          child: TextFormField(
            initialValue: name,
            maxLength: 24,
            autofocus: true,
            decoration: const InputDecoration(
              labelText: 'Name, nickname or ID',
              helperText: 'Saved only on this device',
            ),
            onChanged: (v) => name = v,
            validator: (v) => v!.trim().isEmpty ? 'Enter an ID' : null,
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () {
              if (key.currentState!.validate()) Navigator.pop(ctx, name.trim());
            },
            child: const Text('Save'),
          ),
        ],
      ),
    );
    if (id != null && mounted)
      await save(context, s.update(s.prefs.setString('player', id)));
  }

  @override
  Widget build(BuildContext context) {
    final id = context.watch<Store>().player;
    return feed([
      heading('Games Arena', size: 28),
      const SizedBox(height: 6),
      const Text('Two players • One phone • Offline'),
      const SizedBox(height: 24),
      Panel(
        Row(
          children: [
            badge(context, Icons.sports_esports_outlined),
            const SizedBox(width: 12),
            Expanded(
              child: heading(id.isEmpty ? 'Set Arena ID' : id, size: 16),
            ),
            const Icon(Icons.edit_outlined, size: 19),
          ],
        ),
        tap: edit,
      ),
      section('Pass and play'),
      for (int i = 0; i < 3; i++)
        Padding(
          padding: const EdgeInsets.only(bottom: 12),
          child: Panel(
            Row(
              children: [
                _MiniBoard(i),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      heading(games[i]),
                      Text(
                        [
                          'Checkmate the king',
                          'Drop four in a row',
                          'Line up three marks',
                        ][i],
                      ),
                    ],
                  ),
                ),
                const Icon(Icons.play_arrow_rounded),
              ],
            ),
            tap: () {
              if (id.isEmpty) {
                edit();
              } else {
                push(context, MatchPage(i, id));
              }
            },
          ),
        ),
    ]);
  }
}

class MatchPage extends StatefulWidget {
  final int game;
  final String name;
  const MatchPage(this.game, this.name, {super.key});
  @override
  State<MatchPage> createState() => _MatchState();
}

class _MatchState extends State<MatchPage> {
  late LineGame line = LineGame(widget.game == 1);
  ch.Chess chess = ch.Chess();
  String? selected;
  final targets = <String>{};
  bool get board => widget.game == 0;
  String sq(int i) => '${'abcdefgh'[i % 8]}${8 - i ~/ 8}';
  String get status {
    final first = board ? chess.turn == ch.Chess.WHITE : line.player == 1;
    final who = first ? widget.name : 'Guest';
    if (board && chess.in_checkmate)
      return '${first ? "Guest" : widget.name} wins by checkmate';
    if (board ? chess.in_draw : line.result == 0) return 'Draw';
    if (!board && line.result != null) return '$who wins!';
    final marks = [
      ['White', 'Black'],
      ['Green', 'Gold'],
      ['X', 'O'],
    ];
    return '$who • ${marks[widget.game][first ? 0 : 1]}${board && chess.in_check ? " • Check" : ""}';
  }

  Future<void> choose(String square) async {
    if (chess.game_over) return;
    if (targets.contains(square)) {
      String? promote;
      if (chess.get(selected!)!.type == ch.Chess.PAWN &&
          '18'.contains(square[1])) {
        promote = await showDialog<String>(
          context: context,
          builder: (c) => SimpleDialog(
            title: const Text('Promote pawn'),
            children: [
              for (final v in ['Queen', 'Rook', 'Bishop', 'Knight'])
                SimpleDialogOption(
                  onPressed: () => Navigator.pop(
                    c,
                    v == 'Knight' ? 'n' : v[0].toLowerCase(),
                  ),
                  child: Text(v),
                ),
            ],
          ),
        );
        if (promote == null || !mounted) return;
      }
      chess.move({'from': selected, 'to': square, 'promotion': promote});
      selected = null;
      targets.clear();
    } else {
      targets.clear();
      selected = chess.get(square)?.color == chess.turn && selected != square
          ? square
          : null;
      if (selected != null)
        targets.addAll(
          chess
              .generate_moves()
              .where((m) => m.fromAlgebraic == square)
              .map((m) => m.toAlgebraic),
        );
    }
    setState(() {});
  }

  Widget tile(int i, double size) {
    final pos = sq(i), piece = chess.get(pos);
    final white = piece?.color == ch.Chess.WHITE;
    final symbol = piece == null ? '' : '♟♞♝♜♛♚'[piece.type.shift];
    return Semantics(
      label: '$pos ${piece == null ? "" : piece.type.name}',
      button: true,
      child: GestureDetector(
        onTap: () => choose(pos),
        child: Container(
          alignment: Alignment.center,
          decoration: BoxDecoration(
            color: pos == selected
                ? const Color(0xfff3c960)
                : (i % 8 + i ~/ 8).isEven
                ? const Color(0xffe4f1df)
                : const Color(0xff68ab8b),
            border: targets.contains(pos)
                ? Border.all(color: const Color(0xff007044), width: 3)
                : null,
          ),
          child: piece == null && targets.contains(pos)
              ? const Icon(Icons.circle, size: 12, color: Color(0xff007044))
              : FittedBox(
                  child: Text(
                    symbol,
                    textScaler: TextScaler.noScaling,
                    style: TextStyle(
                      fontFamily: 'Pieces',
                      fontSize: size * .82,
                      height: 1.1,
                      color: white ? Colors.white : const Color(0xff0a211c),
                      shadows: white
                          ? const [Shadow(color: Colors.black, blurRadius: 3)]
                          : null,
                    ),
                  ),
                ),
        ),
      ),
    );
  }

  Widget mark(int i, double size) {
    final p = line.cells[i];
    return GestureDetector(
      onTap: () {
        if (line.play(i)) setState(() {});
      },
      child: Container(
        margin: const EdgeInsets.all(3),
        decoration: BoxDecoration(
          shape: line.gravity ? BoxShape.circle : BoxShape.rectangle,
          borderRadius: line.gravity ? null : BorderRadius.circular(14),
          color: p == 0 || !line.gravity
              ? palette(context).surface
              : p == 1
              ? const Color(0xff10b981)
              : const Color(0xffffbd42),
        ),
        child: p == 0 || line.gravity
            ? null
            : Icon(
                p == 1 ? Icons.close_rounded : Icons.circle_outlined,
                size: size * .6,
                color: p == 1
                    ? palette(context).primary
                    : const Color(0xffc67b16),
              ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final n = board ? 8 : line.width;
    return Scaffold(
      appBar: AppBar(title: Text(games[widget.game])),
      body: feed([
        heading(status, size: 22),
        const SizedBox(height: 8),
        Text(
          [
            'Select a piece, then a highlighted square.',
            'Tap any column to drop a disc.',
            'Tap an empty square.',
          ][widget.game],
        ),
        const SizedBox(height: 22),
        Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 480),
            child: ClipRRect(
              borderRadius: BorderRadius.circular(12),
              child: ColoredBox(
                color: palette(context).outlineVariant,
                child: LayoutBuilder(
                  builder: (ctx, b) => GridView.count(
                    padding: EdgeInsets.zero,
                    physics: const NeverScrollableScrollPhysics(),
                    shrinkWrap: true,
                    crossAxisCount: n,
                    children: [
                      for (int i = 0; i < (board ? 64 : line.cells.length); i++)
                        board
                            ? tile(i, b.maxWidth / n)
                            : mark(i, b.maxWidth / n),
                    ],
                  ),
                ),
              ),
            ),
          ),
        ),
        const SizedBox(height: 22),
        OutlinedButton.icon(
          onPressed: () => setState(() {
            chess = ch.Chess();
            line = LineGame(widget.game == 1);
            selected = null;
            targets.clear();
          }),
          label: const Text('New game'),
          icon: const Icon(Icons.refresh),
        ),
      ]),
    );
  }
}

class _MiniBoard extends StatelessWidget {
  final int game;
  const _MiniBoard(this.game);
  @override
  Widget build(BuildContext context) {
    const gold = Color(0xffffc35c), mint = Color(0xff5de0a9);
    return ExcludeSemantics(
      child: Container(
        width: 68,
        height: 68,
        clipBehavior: Clip.antiAlias,
        decoration: BoxDecoration(
          color: const Color(0xff073e2c),
          borderRadius: BorderRadius.circular(16),
        ),
        child: Stack(
          alignment: Alignment.center,
          children: [
            if (game == 0) ...[
              for (int i = 0; i < 16; i++)
                Positioned(
                  left: i % 4 * 17.0,
                  top: i ~/ 4 * 17.0,
                  child: ColoredBox(
                    color: (i % 4 + i ~/ 4).isEven
                        ? const Color(0xff217252)
                        : const Color(0xff0b523e),
                    child: const SizedBox.square(dimension: 17),
                  ),
                ),
              const Text(
                '♞',
                textScaler: TextScaler.noScaling,
                style: TextStyle(
                  fontFamily: 'Pieces',
                  fontSize: 47,
                  color: Colors.white,
                  height: 1.05,
                ),
              ),
            ],
            if (game == 1)
              for (int i = 0; i < 16; i++)
                Positioned(
                  left: 9 + i % 4 * 13.0,
                  top: 9 + i ~/ 4 * 13.0,
                  child: Icon(
                    Icons.circle,
                    size: 11,
                    color: [3, 6, 9, 12, 15].contains(i)
                        ? gold
                        : [7, 10, 11, 13, 14].contains(i)
                        ? mint
                        : Colors.white24,
                  ),
                ),
            if (game == 2)
              for (int i = 0; i < 9; i++)
                Positioned(
                  left: 7 + i % 3 * 18.0,
                  top: 7 + i ~/ 3 * 18.0,
                  child: Icon(
                    i % 4 == 0 ? Icons.close_rounded : Icons.circle_outlined,
                    size: 17,
                    color: i % 4 == 0
                        ? gold
                        : [1, 5, 6].contains(i)
                        ? mint
                        : Colors.white12,
                  ),
                ),
          ],
        ),
      ),
    );
  }
}
