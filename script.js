// 画面の部品を取得する
const ingredientsInput = document.getElementById("ingredients");
const originalInput = document.getElementById("original-servings");
const targetInput = document.getElementById("target-servings");
const showButton = document.getElementById("show-button");
const errorMessage = document.getElementById("error");
const resultList = document.getElementById("result");

// 全角数字（０〜９）と全角ピリオド（．）を半角に直す
// レシピサイトでは「卵２個」のように全角で書かれていることが多いため
function toHalfWidth(text) {
  return text
    .replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .replace(/．/g, ".");
}

// 計算結果を見やすくする（例：0.30000000000000004 → 0.3）
// 小数第2位までに丸めて、末尾の余分な0は付けない
function formatNumber(value) {
  return String(Math.round(value * 100) / 100);
}

// 1行分の材料を変換する
// 最初に出てくる数字だけを「× 倍率」で置き換える
function scaleLine(line, ratio) {
  const text = toHalfWidth(line);

  // 分数（1/2 など）はまだ対応していないので、そのまま返す
  if (/\d\s*\/\s*\d/.test(text)) {
    return line;
  }

  // 数字が見つからない行（少々・適量など）は replace しても変わらない
  return text.replace(/\d+(\.\d+)?/, (num) => formatNumber(Number(num) * ratio));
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
    const item = document.createElement("li");
    item.textContent = scaleLine(line, ratio); // textContent を使うと、貼り付けた文字がHTMLとして実行されない
    resultList.appendChild(item);
  }
});
