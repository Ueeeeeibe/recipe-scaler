// 画面を動かす処理
// 分量の計算（scaleLine・joinSplitLines）は converter.js にある

// 画面の部品を取得する
const ingredientsInput = document.getElementById("ingredients");
const originalInput = document.getElementById("original-servings");
const targetInput = document.getElementById("target-servings");
const showButton = document.getElementById("show-button");
const errorMessage = document.getElementById("error");
const resultList = document.getElementById("result");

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
