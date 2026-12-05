// 画面の部品を取得する
const ingredientsInput = document.getElementById("ingredients");
const showButton = document.getElementById("show-button");
const resultList = document.getElementById("result");

// 「表示する」ボタンが押されたときの処理
showButton.addEventListener("click", () => {
  // 貼り付けたテキストを1行ずつに分け、空の行は取り除く
  const lines = ingredientsInput.value
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "");

  // 前回の表示を消してから、1行ずつリストに追加する
  resultList.innerHTML = "";
  for (const line of lines) {
    const item = document.createElement("li");
    item.textContent = line; // textContent を使うと、貼り付けた文字がHTMLとして実行されない
    resultList.appendChild(item);
  }
});
