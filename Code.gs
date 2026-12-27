/**
 * りすの道 Webメニュー表 API
 * スプレッドシート「メニュー一覧」「ページ設定・注記」をJSONで返す。
 * デプロイ: ウェブアプリ / 実行ユーザー: 自分 / アクセスできるユーザー: 全員
 */
function doGet() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var data = {
    items: readSheet_(ss.getSheetByName('メニュー一覧'), [
      'page', 'pageTitle', 'category', 'subcategory',
      'name', 'variant', 'price', 'priceText', 'note'
    ]),
    pages: readSheet_(ss.getSheetByName('ページ設定・注記'), [
      'page', 'title', 'version', 'pageLabel', 'footer'
    ]),
    updatedAt: new Date().toISOString()
  };
  return ContentService
    .createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}

function readSheet_(sheet, keys) {
  if (!sheet) return [];
  var values = sheet.getDataRange().getValues();
  var rows = [];
  for (var i = 1; i < values.length; i++) { // 1行目はヘッダー
    var row = values[i];
    var isEmpty = row.every(function (c) { return String(c).trim() === ''; });
    if (isEmpty) continue;
    var obj = {};
    keys.forEach(function (key, j) {
      var v = row[j];
      obj[key] = (v === null || v === undefined) ? '' : String(v).trim();
    });
    rows.push(obj);
  }
  return rows;
}
