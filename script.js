// 画面の部品を取得する
const ingredientsInput = document.getElementById("ingredients");
const originalInput = document.getElementById("original-servings");
const targetInput = document.getElementById("target-servings");
const showButton = document.getElementById("show-button");
const errorMessage = document.getElementById("error");
const resultList = document.getElementById("result");

// 全角の数字・英字（０〜９、Ａ〜ｚ）・ピリオド（．）・スラッシュ（／）を半角に直す
// レシピサイトでは「卵２個」「１／２本」「１００ｇ」のように全角で書かれていることが多いため
function toHalfWidth(text) {
  return text
    .replace(/[０-９Ａ-Ｚａ-ｚ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/．/g, ".")
    .replace(/／/g, "/");
}

// 計算結果を見やすくする（例：0.30000000000000004 → 0.3）
// 小数第2位までに丸めて、末尾の余分な0は付けない
function formatNumber(value) {
  return String(Math.round(value * 100) / 100);
}

// ===== 使いやすい量に丸める =====

// 整数と分数の文字をつなげる（例：1 と "1/2" → "1と1/2"、0 と "1/4" → "1/4"、2 と "" → "2"）
function joinWholeAndFraction(whole, fraction) {
  if (fraction === "") return String(whole);
  if (whole === 0) return fraction;
  return `${whole}と${fraction}`;
}

// 「1/4 が quarters 個」を文字にする（例：6 → "1と1/2"、1 → "1/4"）
function quarterText(quarters) {
  const whole = Math.floor(quarters / 4);
  const fraction = ["", "1/4", "1/2", "3/4"][quarters % 4];
  return joinWholeAndFraction(whole, fraction);
}

// 個・本・枚などの数を、きりのよい分数に丸める
// 例：0.13 → "1/8"、1.5 → "1と1/2"、0.66 → "2/3"
// 10以上の大きな数は、分数にすると読みにくいので整数にする
const FRACTIONS = [
  [0, ""], [1 / 8, "1/8"], [1 / 4, "1/4"], [1 / 3, "1/3"], [1 / 2, "1/2"],
  [2 / 3, "2/3"], [3 / 4, "3/4"], [1, ""],
];

function roundCount(value) {
  if (value >= 10) return String(Math.round(value));

  let whole = Math.floor(value);
  const rest = value - whole;
  // 小数の部分に、いちばん近い分数を探す
  let [nearValue, nearText] = FRACTIONS[0];
  for (const [v, t] of FRACTIONS) {
    if (Math.abs(rest - v) < Math.abs(rest - nearValue)) {
      [nearValue, nearText] = [v, t];
    }
  }
  if (nearValue === 1) whole += 1;
  // 少しでも使う材料が「0個」と表示されないよう、最小は 1/8 にする
  if (whole === 0 && nearText === "") return "1/8";
  return joinWholeAndFraction(whole, nearText);
}

// 大さじ・小さじの量を、量りやすい表し方にする
// いったん小さじの量に直してから考える（大さじ1 = 小さじ3）
//   小さじ1/8 未満 → 「少々」
//   小さじ3 未満   → 小さじを 1/4 刻み（例：小さじ1と1/2）
//   小さじ3 以上   → 大さじ＋残りを小さじ1/2 刻み（例：大さじ1と1/2、大さじ1と小さじ1）
function roundSpoon(teaspoons) {
  if (teaspoons < 1 / 8) return "少々";

  if (teaspoons < 3) {
    const quarters = Math.max(1, Math.round(teaspoons * 4)); // 小さじ1/4 が何個分か（最小 1/4）
    if (quarters === 12) return "大さじ1"; // 四捨五入でちょうど小さじ3になったとき
    return "小さじ" + quarterText(quarters);
  }

  const halves = Math.round(teaspoons * 2); // 小さじ1/2 が何個分か
  const tablespoons = Math.floor(halves / 6); // 大さじ1 = 小さじ1/2 × 6
  const restHalves = halves - tablespoons * 6;
  if (restHalves === 0) return `大さじ${tablespoons}`;
  if (restHalves === 3) return `大さじ${tablespoons}と1/2`; // 残りが小さじ1と1/2 = 大さじ1/2
  return `大さじ${tablespoons}と小さじ${quarterText(restHalves * 2)}`;
}

// g・ml などの量を、量に応じた刻みで丸める
//   10 未満 → 整数、100 未満 → 5 刻み、100 以上 → 10 刻み
// 丸めて0になるほど少ないときは null を返す（呼び出し元で「少々」にする）
function roundMetric(value) {
  const step = value < 10 ? 1 : value < 100 ? 5 : 10;
  const rounded = Math.round(value / step) * step;
  return rounded === 0 ? null : String(rounded);
}

// ===== 分量の読み取りと変換 =====

// 分量を表すパターン（左から順に、先に当てはまったものを使う）
// 末尾の g は「行の中のすべてを探す」、i は「英字の大文字・小文字を区別しない」という意味
//   前に付く単位：「大さじ」「小さじ」 → spoon
//   数字の部分：
//     1. 帯分数：「1と1/2」  → whole=1, num=1, den=2
//     2. 分数　：「1/2」     → num=1, den=2
//     3. 数字　：「2」「1.5」 → plain="2"
//   後ろに付く単位：「g」「ml」「kg」など → unit
const QUANTITY_PATTERN =
  /(?:(?<spoon>大さじ|小さじ)\s*)?(?:(?<whole>\d+)\s*と\s*(?<num>\d+)\s*\/\s*(?<den>\d+)|(?<num2>\d+)\s*\/\s*(?<den2>\d+)|(?<plain>\d+(?:\.\d+)?))(?<unit>\s*(?:kg|g|グラム|ml|cc|l|ℓ|リットル)(?![a-z]))?/gi;

// 見つかった1つの分量に倍率をかけて、使いやすい量の文字にする
function scaleQuantity(groups, ratio) {
  const value = toNumber(groups) * ratio;
  const unit = (groups.unit ?? "").trim();

  // 大さじ・小さじ：小さじに直して丸める（「大さじ」「小さじ」の文字も作り直す）
  if (groups.spoon) {
    const teaspoons = groups.spoon === "大さじ" ? value * 3 : value;
    return roundSpoon(teaspoons);
  }

  // g・ml・cc：量に応じた刻みで丸める
  if (/^(g|グラム|ml|cc)$/i.test(unit)) {
    const rounded = roundMetric(value);
    return rounded === null ? "少々" : rounded + unit;
  }

  // kg・リットル：丸めると量が大きく変わるので、小数のまま
  if (unit !== "") {
    return formatNumber(value) + unit;
  }

  // それ以外（個・本・枚・カップなど）：分数に丸める
  return roundCount(value);
}

// 見つかった数字のパターンを、計算できる数値に直す
// 分母が0のときは計算できないので null を返す
function toNumber(groups) {
  if (groups.plain !== undefined) {
    return Number(groups.plain);
  }
  const whole = Number(groups.whole ?? 0);
  const num = Number(groups.num ?? groups.num2);
  const den = Number(groups.den ?? groups.den2);
  if (den === 0) {
    return null;
  }
  return whole + num / den;
}

// 1行分の材料を変換する
// 行の中のすべての分量（数字・分数・帯分数）を「× 倍率」で置き換え、使いやすい量に丸める
// 例：「1/4個（300g）」→ ×0.5 →「1/8個（150g）」
// 戻り値：{ text: 表示する文字, note: 変換できなかった理由（変換できたときは null） }
function scaleLine(line, ratio) {
  const text = toHalfWidth(line);
  const matches = [...text.matchAll(QUANTITY_PATTERN)];

  // 数字が見つからない行（少々・適量など）は、もともと変換不要なので印は付けない
  if (matches.length === 0) {
    return { text: line, note: null };
  }

  // 1つでも計算できない分量（分母が0）があれば、行全体を元のままにする
  // 一部だけ変換すると、どれが変わったのか分かりにくくなるため
  if (matches.some((match) => toNumber(match.groups) === null)) {
    return { text: line, note: "分母が0のため、元の分量のままです" };
  }

  // 1回目：「2〜3個」のような幅を見つけて、両側の単位をそろえる
  const items = matches.map((match) => ({ match, groups: { ...match.groups }, suffix: "" }));
  for (let i = 1; i < items.length; i++) {
    const start = items[i - 1]; // 幅の前側
    const end = items[i]; // 幅の後ろ側
    const between = text.slice(start.match.index + start.match[0].length, end.match.index);
    if (!RANGE_SEPARATOR.test(between)) continue;
    end.isRangeEnd = true;

    if (start.groups.spoon) {
      // 「大さじ1〜2」：後ろ側に前側の大さじ・小さじを引き継ぐ
      end.groups.spoon ??= start.groups.spoon;
    } else if (end.groups.unit) {
      // 「100〜150g」：前側にも g を付けて、同じ丸め方にする（→「50g〜75g」）
      start.groups.unit ??= end.groups.unit;
    } else if (!end.groups.spoon) {
      // 「2〜3個」：後ろ側のすぐ後ろの単位（「個」など）を、前側にも付ける（→「1個〜1と1/2個」）
      start.suffix = unitWordAfter(text, end.match);
    }
  }

  // 2回目：分量を左から順に変換し、間の文字と一緒につなげ直す
  let scaled = "";
  let position = 0; // どこまで処理したか
  let previous = null; // 1つ前の分量の変換結果
  for (const item of items) {
    const between = text.slice(position, item.match.index);
    const result = scaleQuantity(item.groups, ratio);

    if (item.isRangeEnd && result === previous.result) {
      // 丸めた結果、幅の両側が同じ量になったら1つだけ表示する（例：「少々〜少々」→「少々」）
      // 前側に付けた単位は、後ろに元の単位が続くので取り除く（「1個〜1個」→「1個」）
      scaled = scaled.slice(0, scaled.length - previous.suffix.length);
    } else if (item.isRangeEnd && sameSingleSpoon(previous.result, result)) {
      // 幅の両側が同じ単位なら、後ろ側の単位を省く（例：「大さじ1〜大さじ2」→「大さじ1〜2」）
      scaled += between + result.slice(3) + item.suffix;
    } else {
      scaled += between + result + item.suffix;
    }
    position = item.match.index + item.match[0].length;
    previous = { result, suffix: item.suffix };
  }
  scaled += text.slice(position);
  return { text: scaled, note: null };
}

// 幅を表す記号（「1〜2」の「〜」など）だけかどうかを判定する
const RANGE_SEPARATOR = /^\s*[〜～~\-－]\s*$/;

// 分量のすぐ後ろにある単位の言葉（「個」「切れ」「カップ」など）を取り出す
// かっこ・空白・記号・数字が来たらそこで区切り、長すぎないよう3文字までにする
function unitWordAfter(text, match) {
  const after = text.slice(match.index + match[0].length);
  const word = after.match(/^[^\s\d()（）［］\[\]、,・。〜～~\-－\/]{1,3}/);
  return word ? word[0] : "";
}

// 2つの量が、どちらも同じ単位（大さじ／小さじ）1つだけで表されているかを判定する
// 「大さじ1と小さじ1」のように単位が2つあるものは、省くと分かりにくいので対象外
function sameSingleSpoon(a, b) {
  const unit = a.slice(0, 3);
  const isSingle = (text) => text.startsWith(unit) && !text.slice(3).includes("さじ");
  return (unit === "大さじ" || unit === "小さじ") && isSingle(a) && isSingle(b);
}

// 分量だけが書かれた行かどうかを判定する
// 数字・計量の単位・「少々」などの言葉で始まる行を「分量の行」とみなす
const AMOUNT_LINE_PATTERN = /^(\d|各|大さじ|小さじ|カップ|少々|少量|適量|適宜|ひとつまみ|お好み|ひとかけ)/;

function isAmountLine(line) {
  return AMOUNT_LINE_PATTERN.test(toHalfWidth(line));
}

// 「材料名の行」の次に「分量の行」が続いていたら、1つの材料としてまとめる
// レシピサイトからコピーすると「かぼちゃ」「1/4個」のように2行に分かれることがあるため
// 戻り値：[{ name: 材料名, amount: 分量 }] の配列（まとめなかった行は name が null）
function joinSplitLines(lines) {
  const items = [];
  for (let i = 0; i < lines.length; i++) {
    const current = lines[i];
    const next = lines[i + 1];
    if (!isAmountLine(current) && next !== undefined && isAmountLine(next)) {
      items.push({ name: current, amount: next });
      i++; // 次の行（分量）はまとめ済みなので飛ばす
    } else {
      items.push({ name: null, amount: current });
    }
  }
  return items;
}

// 「変換する」ボタンが押されたときの処理
showButton.addEventListener("click", () => {
  const original = Number(originalInput.value);
  const target = Number(targetInput.value);

  // 人数が正しく入力されているか確認する（空欄・0以下は計算できない）
  if (!(original > 0) || !(target > 0)) {
    errorMessage.textContent = "人数には0より大きい数を入力してください";
    resultList.innerHTML = "";
    return;
  }
  errorMessage.textContent = "";

  const ratio = target / original;

  // 貼り付けたテキストを1行ずつに分け、空の行は取り除く
  const lines = ingredientsInput.value
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "");

  // 前回の表示を消してから、変換した材料を1つずつリストに追加する
  resultList.innerHTML = "";
  for (const { name, amount } of joinSplitLines(lines)) {
    const result = scaleLine(amount, ratio); // 材料名の中の数字は変換しないよう、分量だけを変換する
    const item = document.createElement("li");

    // textContent を使うと、貼り付けた文字がHTMLとして実行されない
    if (name !== null) {
      // 材料名を左、分量を右に並べて表示する
      const nameSpan = document.createElement("span");
      nameSpan.className = "name";
      nameSpan.textContent = name;
      const amountSpan = document.createElement("span");
      amountSpan.className = "amount";
      amountSpan.textContent = result.text;
      item.classList.add("joined");
      item.append(nameSpan, amountSpan);
    } else {
      item.textContent = result.text;
    }

    // 変換できなかった行には、印と理由を付ける
    if (result.note) {
      item.classList.add("unconverted");
      const note = document.createElement("span");
      note.className = "note";
      note.textContent = "⚠ " + result.note;
      item.appendChild(note);
    }

    resultList.appendChild(item);
  }
});
