// Face finder for the Holo framing (CARDS-C1b): macOS Vision, no dependency. Usage: faces <png> (one or more); prints JSON lines.
import Foundation
import Vision
import AppKit

func centroid(_ r: VNFaceLandmarkRegion2D?) -> CGPoint? {
  guard let r = r, r.pointCount > 0 else { return nil }
  var x: CGFloat = 0, y: CGFloat = 0
  for p in r.normalizedPoints { x += p.x; y += p.y }
  return CGPoint(x: x / CGFloat(r.pointCount), y: y / CGFloat(r.pointCount))
}
for path in CommandLine.arguments.dropFirst() {
  guard let img = NSImage(contentsOfFile: path), let cg = img.cgImage(forProposedRect: nil, context: nil, hints: nil) else { print("{\"file\":\"\(path)\",\"error\":\"load\"}"); continue }
  let req = VNDetectFaceLandmarksRequest()
  let h = VNImageRequestHandler(cgImage: cg, options: [:])
  try? h.perform([req])
  var out: [[String: Any]] = []
  for f in (req.results ?? []) {
    let b = f.boundingBox // normalized, origin bottom-left
    var d: [String: Any] = ["x": b.minX, "y": 1 - b.maxY, "w": b.width, "h": b.height, "conf": f.confidence]
    if let l = f.landmarks, let le = centroid(l.leftEye), let re = centroid(l.rightEye) {
      // landmark points are normalized to the bounding box
      let lx = b.minX + le.x * b.width, ly = 1 - (b.minY + le.y * b.height)
      let rx = b.minX + re.x * b.width, ry = 1 - (b.minY + re.y * b.height)
      d["eyes"] = [(lx + rx) / 2, (ly + ry) / 2]
    }
    out.append(d)
  }
  let obj: [String: Any] = ["file": (path as NSString).lastPathComponent, "faces": out]
  let data = try! JSONSerialization.data(withJSONObject: obj, options: [])
  print(String(data: data, encoding: .utf8)!)
}
