import { Chess } from "chess.js";

const squareName = Array.from({ length: 64 }, (_, square) =>
  "abcdefgh"[square % 8] + (1 + Math.floor(square / 8)),
);
const squareNumber = new Map(squareName.map((name, square) => [name, square]));
const fromOx88 = Array.from({ length: 128 }, (_, square) =>
  (square & 0x88) === 0 ? (7 - (square >> 4)) * 8 + (square & 7) : undefined,
);
const squareSymmetries = [
  (file, rank) => [file, rank],
  (file, rank) => [7 - rank, file],
  (file, rank) => [7 - file, 7 - rank],
  (file, rank) => [rank, 7 - file],
  (file, rank) => [7 - file, rank],
  (file, rank) => [file, 7 - rank],
  (file, rank) => [rank, file],
  (file, rank) => [7 - rank, 7 - file],
].map((transform) => squareName.map((_, square) => {
  const [file, rank] = transform(square % 8, Math.floor(square / 8));
  return rank * 8 + file;
}));

const boardCombinations = 64 ** 3;
const totalPositions = 4 * boardCombinations;
const draw = Infinity;
const encoding = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const chess = new Chess();
const counts = {
  tested: 0, legal: 0, invalid: 0, overlaps: 0, previousKingAttacked: 0,
  moves: 0, mates: 0, stalemates: 0, captures: 0, draws: 0, orbits: 0,
};

function optionsFor(args) {
  if (args.length === 0) return { part: 1, parts: 1 };
  if (args.length === 1 && args[0] === "--pilot") return { pilot: true };
  if (args.length === 1 && args[0] === "--yardim") return { help: true };
  const match = args.length === 1 && /^--parca=(\d+)\/(\d+)$/.exec(args[0]);
  if (match) {
    const part = Number(match[1]);
    const parts = Number(match[2]);
    if (Number.isSafeInteger(parts) && part >= 1 && part <= parts && parts <= totalPositions) {
      return { part, parts };
    }
  }
  throw new Error("Kullanım: node scripts/satranc-mat-karsilastir.mjs [--pilot | --parca=1/8]");
}

function fenFor(type, king, piece, loneKing, attackerTurn) {
  const squares = Array(64).fill("");
  squares[king] = "K";
  squares[piece] = type.toUpperCase();
  squares[loneKing] = "k";

  const ranks = [];
  for (let rank = 7; rank >= 0; rank--) {
    let empty = 0;
    let row = "";
    for (let file = 0; file < 8; file++) {
      const token = squares[rank * 8 + file];
      if (token === "") {
        empty++;
      } else {
        if (empty) row += empty;
        empty = 0;
        row += token;
      }
    }
    if (empty) row += empty;
    ranks.push(row);
  }
  return `${ranks.join("/")} ${attackerTurn ? "w" : "b"} - - 0 1`;
}

function positionName(type, king, piece, loneKing, attackerTurn) {
  const ending = type === "r" ? "KRK" : "KQK";
  return `${ending}, beyaz şah ${squareName[king]}, ağır taş ${squareName[piece]}, siyah şah ${squareName[loneKing]}, sıra ${attackerTurn ? "beyaz" : "siyah"}`;
}

function fail(reason, type, king, piece, loneKing, attackerTurn) {
  throw new Error(`${reason} (${positionName(type, king, piece, loneKing, attackerTurn)}).`);
}

function pack(king, piece, loneKing) {
  return (king * 64 + piece) * 64 + loneKing;
}

function verifyChessAdapter() {
  // chess.js 1.4.0'daki _moves, genel moves API'sinin kullandığı yasal hamle
  // üreticisidir. SAN ve her hamle için FEN üretimini atlamak taramayı hızlandırır.
  for (const type of ["r", "q"]) {
    for (const [king, piece, loneKing, attackerTurn] of [
      ["b6", "h7", "a8", true],
      ["b6", "h8", "a8", false],
      ["h1", "b8", "a8", false],
      ["d4", "a2", "g7", false],
    ]) {
      chess.load(fenFor(type, squareNumber.get(king), squareNumber.get(piece),
        squareNumber.get(loneKing), attackerTurn));
      const publicMoves = chess.moves({ verbose: true })
        .map(({ from, to, captured }) => `${from}${to}/${captured ?? ""}`).sort();
      const rawMoves = chess._moves().map(({ from, to, captured }) =>
        `${squareName[fromOx88[from]]}${squareName[fromOx88[to]]}/${captured ?? ""}`,
      ).sort();
      if (publicMoves.join(" ") !== rawMoves.join(" ")) {
        throw new Error("chess.js yasal hamle arayüzleri farklı sonuç verdi.");
      }
    }
  }
}

function createVerifier(mateSteps, mateIndex, mateData) {
  if (typeof mateSteps !== "function" || typeof mateIndex !== "function" ||
      typeof mateData !== "string" || mateData.length === 0 || /[^0-9A-Z_-]/.test(mateData)) {
    throw new Error("Mat modüllerindeki dışa aktarımlar veya veri alfabesi hatalı.");
  }

  function entry(type, king, piece, loneKing, attackerTurn) {
    const index = mateIndex(type, king, piece, loneKing, attackerTurn);
    if (!Number.isSafeInteger(index) || index < 0 || index >= mateData.length) {
      fail(`Geçersiz tablo dizini: ${index}`, type, king, piece, loneKing, attackerTurn);
    }
    return mateData[index];
  }

  function verifySymmetry(type, king, piece, loneKing, attackerTurn, value, check, moves, pilot) {
    const current = pack(king, piece, loneKing);
    if (!pilot && squareSymmetries.some((map) =>
      pack(map[king], map[piece], map[loneKing]) < current)) return;

    counts.orbits++;
    for (const map of squareSymmetries) {
      const targetKing = map[king];
      const targetPiece = map[piece];
      const targetLoneKing = map[loneKing];
      if (entry(type, targetKing, targetPiece, targetLoneKing, attackerTurn) !== value) {
        fail("Mat uzaklığı tahta simetrisinde değişti", type,
          targetKing, targetPiece, targetLoneKing, attackerTurn);
      }
      const target = mateSteps(type, targetKing, targetPiece, targetLoneKing, attackerTurn);
      if (moves === null) {
        if (target !== null) {
          fail("Geçersiz konum tahta simetrisinde yasal oldu", type,
            targetKing, targetPiece, targetLoneKing, attackerTurn);
        }
        continue;
      }
      const codes = new Set(target?.codes);
      if (target?.check !== check || codes.size !== moves.length ||
          target?.codes.length !== moves.length) {
        fail("Şah tehdidi veya yasal hamle sayısı tahta simetrisinde değişti", type,
          targetKing, targetPiece, targetLoneKing, attackerTurn);
      }
      for (const { from, to } of moves) {
        if (!codes.has(squareName[map[fromOx88[from]]] + squareName[map[fromOx88[to]]])) {
          fail("Yasal hamle tahta simetrisinde kayboldu", type,
            targetKing, targetPiece, targetLoneKing, attackerTurn);
        }
      }
    }
  }

  return function verify(type, king, piece, loneKing, attackerTurn, pilot = false) {
    counts.tested++;
    const candidate = mateSteps(type, king, piece, loneKing, attackerTurn);
    const actual = entry(type, king, piece, loneKing, attackerTurn);
    const overlap = king === piece || king === loneKing || piece === loneKing;
    let previousKingAttacked = false;
    if (overlap) {
      counts.overlaps++;
    } else {
      chess.load(fenFor(type, king, piece, loneKing, attackerTurn), { skipValidation: true });
      previousKingAttacked = attackerTurn
        ? chess.isAttacked(squareName[loneKing], "w")
        : chess.isAttacked(squareName[king], "b");
      if (previousKingAttacked) counts.previousKingAttacked++;
    }

    if (overlap || previousKingAttacked) {
      counts.invalid++;
      if (candidate !== null || actual !== "_") {
        fail("Geçersiz konum için hamle veya mat uzaklığı döndü", type, king, piece, loneKing,
          attackerTurn);
      }
      verifySymmetry(type, king, piece, loneKing, attackerTurn, actual, null, null, pilot);
      return;
    }

    counts.legal++;
    const check = chess.isCheck();
    if (candidate?.check !== check || !Array.isArray(candidate?.codes)) {
      fail(`Yasal konumda şah tehdidi veya hamle biçimi farklı. chess.js şah tehdidi: ${check}`,
        type, king, piece, loneKing, attackerTurn);
    }
    const moves = chess._moves();
    const codes = new Set(candidate.codes);
    if (codes.size !== candidate.codes.length || codes.size !== moves.length) {
      fail(`Yasal hamle kümesinin boyutu farklı. chess.js: ${moves.length}, tablo: ${candidate.codes.join(" ")}`,
        type, king, piece, loneKing, attackerTurn);
    }

    // Tarihsiz konumlarda beyaz en kısa matı seçer. Siyah beraber kalabilirse
    // kalır, yoksa matı geciktirir. Sonlu değerler her savunan hamlesinde ve
    // en az bir saldıran hamlesinde azalır. Beraberlik değerleri matı önleyen
    // bir savunma yolu bırakır. Böylece her konumda yineleme ayrı ayrı sınanır.
    let best = attackerTurn ? draw : 0;
    for (const { from, to, captured } of moves) {
      const start = fromOx88[from];
      const end = fromOx88[to];
      const code = squareName[start] + squareName[end];
      if (!codes.has(code)) {
        fail(`chess.js yasal hamlesi eksik: ${code}`, type, king, piece, loneKing, attackerTurn);
      }
      counts.moves++;

      let next = draw;
      if (!attackerTurn && captured === type && end === piece) {
        counts.captures++;
      } else {
        const nextKing = attackerTurn && start === king ? end : king;
        const nextPiece = attackerTurn && start === piece ? end : piece;
        const nextLoneKing = attackerTurn ? loneKing : end;
        const successor = entry(type, nextKing, nextPiece, nextLoneKing, !attackerTurn);
        if (successor !== "-") {
          next = encoding.indexOf(successor);
          if (next === -1) {
            fail(`Yasal ${code} hamlesinin ardılı geçersiz işaretli`, type, king, piece,
              loneKing, attackerTurn);
          }
        }
      }
      best = attackerTurn ? Math.min(best, next) : Math.max(best, next);
    }

    let expected;
    if (moves.length === 0) {
      if (check) counts.mates++;
      else counts.stalemates++;
      expected = check ? "0" : "-";
    } else {
      expected = best === draw ? "-" : encoding[best + 1];
    }
    if (expected === "-") counts.draws++;
    if (expected === undefined || actual !== expected) {
      fail(`Mat yinelemesi farklı. chess.js hamleleriyle beklenen: ${expected ?? best + 1}, tablo: ${actual}`,
        type, king, piece, loneKing, attackerTurn);
    }

    verifySymmetry(type, king, piece, loneKing, attackerTurn, actual, check, moves, pilot);
  };
}

function visitOrdinal(verify, ordinal, pilot = false) {
  const type = ordinal < 2 * boardCombinations ? "r" : "q";
  const attackerTurn = Math.floor(ordinal / boardCombinations) % 2 === 0;
  const within = ordinal % boardCombinations;
  const king = Math.floor(within / 4096);
  const piece = Math.floor(within / 64) % 64;
  const loneKing = within % 64;
  verify(type, king, piece, loneKing, attackerTurn, pilot);
}

function runPilot(verify) {
  const cases = [
    ["b6", "h8", "a8", false], // mat
    ["b6", "h7", "a8", true],  // bir hamlede mat
    ["c6", "b7", "a8", false], // kaleyle pat
    ["c6", "b6", "a8", false], // vezirle pat
    ["h1", "b8", "a8", false], // savunan ağır taşı alabilir
    ["h1", "b8", "a8", true],  // sıra beyazken siyah şah tehditte
    ["c6", "h7", "d6", false], // bitişik şahlar
    ["h1", "h1", "a8", true],  // çakışan taşlar
  ];
  const ordinals = new Set();
  for (const [king, piece, loneKing, attackerTurn] of cases) {
    const within = pack(squareNumber.get(king), squareNumber.get(piece), squareNumber.get(loneKing));
    for (const typeOffset of [0, 2]) {
      ordinals.add((typeOffset + (attackerTurn ? 0 : 1)) * boardCombinations + within);
    }
  }
  for (let group = 0; group < 4; group++) {
    for (let step = 0; step < 512; step++) {
      ordinals.add(group * boardCombinations + ((step * 7919 + 113) % boardCombinations));
    }
  }
  for (const ordinal of ordinals) visitOrdinal(verify, ordinal, true);
  if (["mates", "stalemates", "captures", "overlaps", "previousKingAttacked"]
    .some((key) => counts[key] === 0)) {
    throw new Error("Pilot örneklemi mat, pat, ağır taş alışı ve geçersiz konumları kapsamalı.");
  }
}

function checkMemory() {
  const peakMiB = process.resourceUsage().maxRSS / 1024;
  if (peakMiB * 1024 ** 2 > 250_000_000) {
    throw new Error(`250 MB bellek sınırı aşıldı (${peakMiB.toFixed(1)} MiB).`);
  }
  return peakMiB;
}

async function main() {
  const options = optionsFor(process.argv.slice(2));
  if (options.help) {
    console.log("Kullanım: node scripts/satranc-mat-karsilastir.mjs [--pilot | --parca=1/8]");
    console.log("Seçeneksiz tüm KRK ve KQK konumlarını tarar. --pilot yaklaşık 2.000 konumu sınar.");
    return;
  }

  const { mateSteps } = await import("./satranc-mat-tablosu.mjs");
  const { mateIndex } = await import("../src/chess/mateIndex.ts");
  const { mateData } = await import("../src/chess/mateData.ts");
  verifyChessAdapter();
  const verify = createVerifier(mateSteps, mateIndex, mateData);
  const start = performance.now();
  if (options.pilot) {
    runPilot(verify);
  } else {
    for (let ordinal = options.part - 1; ordinal < totalPositions; ordinal += options.parts) {
      visitOrdinal(verify, ordinal);
      if (counts.tested % 65536 === 0) checkMemory();
    }
  }

  const format = new Intl.NumberFormat("tr-TR");
  const number = (value) => format.format(value);
  const mode = options.pilot ? "Pilot" : options.parts === 1
    ? "Tam tarama" : `Parça ${options.part}/${options.parts}`;
  const peakMiB = checkMemory();
  console.log(`${mode} geçti. ${number(counts.tested)} konum (${number(counts.legal)} yasal, ${number(counts.invalid)} geçersiz).`);
  console.log(`${number(counts.moves)} yasal hamle, ${number(counts.mates)} mat, ${number(counts.stalemates)} pat, ${number(counts.captures)} ağır taş alışı, ${number(counts.draws)} beraberlik.`);
  console.log(`Sekiz tahta simetrisi için ${number(counts.orbits)} başlangıç konumu denetlendi.`);
  console.log(`Süre ${number((performance.now() - start) / 1000)} sn, tepe bellek ${number(peakMiB)} MiB.`);
}

try {
  await main();
} catch (error) {
  console.error(`Mat tablosu denetimi durdu. ${error.message}`);
  process.exitCode = 1;
}
