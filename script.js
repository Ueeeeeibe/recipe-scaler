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

// 分量を表す数字のパターン（上から順に、先に当てはまったものを使う）
//   1. 帯分数：「1と1/2」  → whole=1, num=1, den=2
//   2. 分数　：「1/2」     → num=1, den=2
//   3. 数字　：「2」「1.5」 → plain="2"
const QUANTITY_PATTERN =
  /(?<whole>\d+)\s*と\s*(?<num>\d+)\s*\/\s*(?<den>\d+)|(?<num2>\d+)\s*\/\s*(?<den2>\d+)|(?<plain>\d+(?:\.\d+)?)/;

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
// 最初に出てくる分量（数字・分数・帯分数）だけを「× 倍率」で置き換える
// 戻り値：{ text: 表示する文字, note: 変換できなかった理由（変換できたときは null） }
function scaleLine(line, ratio) {
  const text = toHalfWidth(line);
  const match = text.match(QUANTITY_PATTERN);

  // 数字が見つからない行（少々・適量など）は、もともと変換不要なので印は付けない
  if (!match) {
    return { text: line, note: null };
  }

  const value = toNumber(match.groups);
  if (value === null) {
    return { text: line, note: "分母が0のため、元の分量のままです" };
  }

  const scaled = text.replace(match[0], formatNumber(value * ratio));
  return { text: scaled, note: null };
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

  // 前回の表示を消してから、変換した行を1行ずつリストに追加する
  resultList.innerHTML = "";
  for (const line of lines) {
    const result = scaleLine(line, ratio);
    const item = document.createElement("li");
    item.textContent = result.text; // textContent を使うと、貼り付けた文字がHTMLとして実行されない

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
