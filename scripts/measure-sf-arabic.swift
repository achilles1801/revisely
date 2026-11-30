// The system font's widths for Arabic (SF Arabic, as iOS draws chrome text), for the tests that check a line fits
// (jest/arabicWidth.ts; BEHAVIOUR.md ACT-37). An Arabic letter's shape and width depend on its neighbours, so a run of
// letters is measured as drawn, never letter by letter; runs don't join across a space, a digit or punctuation, which are
// measured alone. Reads the runs on stdin as a JSON array; writes { style: { run: width } }. On a Mac, through the test:
// MEASURE_ARABIC=1 npx jest rowValuesFit
import AppKit
import CoreText
import Foundation

let styles: [(name: String, size: CGFloat, weight: NSFont.Weight)] = [
  ("meta@13", 13, .regular),     // typeV2.meta (a row's words, the panel's quiet facts)
  ("body@15", 15, .regular),     // typeV2.body (the panel's place)
  ("row@15", 15, .medium),       // a row's name
  ("gold@16", 16, .semibold),    // the Ramadan row's name
  ("figure@16", 16, .bold),      // a row's figure
  ("figure@17", 17, .bold),      // the Ramadan row's
  ("figure@20", 20, .bold),      // the week's name
  ("title@17", 17, .semibold),   // the panel's date
]
let runs = try JSONSerialization.jsonObject(with: FileHandle.standardInput.readDataToEndOfFile()) as! [String]
var out: [String: [String: Double]] = [:]
for s in styles {
  let font = NSFont.systemFont(ofSize: s.size, weight: s.weight)
  var widths: [String: Double] = [:]
  for run in runs {
    let line = CTLineCreateWithAttributedString(NSAttributedString(string: run, attributes: [.font: font]))
    widths[run] = (CTLineGetTypographicBounds(line, nil, nil, nil) * 100).rounded() / 100
  }
  out[s.name] = widths
}
let data = try JSONSerialization.data(withJSONObject: out, options: [.sortedKeys, .withoutEscapingSlashes])
print(String(data: data, encoding: .utf8)!)
