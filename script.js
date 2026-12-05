// 画面の部品を取得する
const ingredientsInput = document.getElementById("ingredients");
const originalInput = document.getElementById("original-servings");
const targetInput = document.getElementById("target-servings");
const showButton = document.getElementById("show-button");
const errorMessage = document.getElementById("error");
const resultList = document.getElementById("result");

// 全角数字（０〜９）・全角ピリオド（．）・全角スラッシュ（／）を半角に直す
// レシピサイトでは「卵２個」「１／２本」のように全角で書かれていることが多いため
function toHalfWidth(text) {
  return text
    .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/．/g, ".")
    .replace(/／/g, "/");
}

// 計算結果を見やすくする（例：0.30000000000000004 → 0.3）
// 小数第2位までに丸めて、末尾の余分な0は付けない
function formatNumber(value) {
  return String(Math.round(value * 100) / 100);
}

// 分量を表す数字のパターン（左から順に、先に当てはまったものを使う）
// 末尾の g は「行の中のすべてを探す」という意味
//   1. 帯分数：「1と1/2」  → whole=1, num=1, den=2
//   2. 分数　：「1/2」     → num=1, den=2
//   3. 数字　：「2」「1.5」 → plain="2"
const QUANTITY_PATTERN =
  /(?<whole>\d+)\s*と\s*(?<num>\d+)\s*\/\s*(?<den>\d+)|(?<num2>\d+)\s*\/\s*(?<den2>\d+)|(?<plain>\d+(?:\.\d+)?)/g;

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
// 行の中のすべての分量（数字・分数・帯分数）を「× 倍率」で置き換える
// 例：「1/4個（300g）」→ 両方の数字を変換する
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

  // replace の最後の引数には、見つかった部分の名前付きグループが入る
  const scaled = text.replace(QUANTITY_PATTERN, (...args) => {
    const groups = args[args.length - 1];
    return formatNumber(toNumber(groups) * ratio);
  });
  return { text: scaled, note: null };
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
