// Right-angled connectors between the cards of charts

// Largest radius in pixels of the rounded corners of links
export const cornerRadius = 8

export const sameX = (a, b) => Math.abs(a - b) < 0.5

export const samePoint = (a, b) => sameX(a[0], b[0]) && sameX(a[1], b[1])

// Width in pixels of the gap in a horizontal line where another line
// crosses it
export const gapWidth = 8

// Returns the parts of a horizontal line from `from` to `to`, at the height
// of the gaps, that lie between the gaps around the x of `gaps`, as SVG path
// commands that start where `from` is. Gaps that overlap are joined; a gap
// that would reach an end of the line is left out.
function lineWithGaps(from, to, gaps) {
  const [x0, y] = from
  const [x1] = to
  const sign = Math.sign(x1 - x0)
  const half = gapWidth / 2
  const spans = gaps
    .filter(
      ([x, gapY]) =>
        sameX(gapY, y) &&
        sign * (x - x0) >= half + 0.5 &&
        sign * (x1 - x) >= half + 0.5
    )
    .map(([x]) => [x - sign * half, x + sign * half])
    .sort((a, b) => sign * (a[0] - b[0]))
  const merged = []
  for (const span of spans) {
    const last = merged.at(-1)
    if (last && sign * (span[0] - last[1]) <= 0) {
      last[1] = sign * (span[1] - last[1]) > 0 ? span[1] : last[1]
    } else {
      merged.push([...span])
    }
  }
  return `${merged
    .map(([start, end]) => `L${start},${y}M${end},${y}`)
    .join('')}L${to.join(',')}`
}

// Returns an SVG path along `points`, whose lines are vertical or
// horizontal, with each corner rounded by up to `cornerRadius`. The first
// and last line can take their whole length for one corner; any other line
// half of its length for each of its two. Straight horizontal parts are
// broken around the points in `gaps`, where other lines cross them.
export function roundedPath(points, gaps = []) {
  const kept = points.filter(
    (point, i) => i === 0 || !samePoint(point, points[i - 1])
  )
  // Corners only, no points in the middle of a straight line
  const corners = kept.filter(
    (point, i) =>
      i === 0 ||
      i === kept.length - 1 ||
      !(
        (sameX(kept[i - 1][0], point[0]) && sameX(point[0], kept[i + 1][0])) ||
        (sameX(kept[i - 1][1], point[1]) && sameX(point[1], kept[i + 1][1]))
      )
  )
  const last = corners.length - 1
  const length = i =>
    Math.hypot(
      corners[i + 1][0] - corners[i][0],
      corners[i + 1][1] - corners[i][1]
    )
  let pen = corners[0]
  let path = `M${pen.join(',')}`
  const lineTo = point => {
    path +=
      sameX(pen[1], point[1]) && !sameX(pen[0], point[0])
        ? lineWithGaps(pen, point, gaps)
        : `L${point.join(',')}`
    pen = point
  }
  for (let i = 1; i < last; i += 1) {
    const [x, y] = corners[i]
    const [inLength, outLength] = [length(i - 1), length(i)]
    const radius = Math.min(
      cornerRadius,
      i === 1 ? inLength : inLength / 2,
      i === last - 1 ? outLength : outLength / 2
    )
    const [inX, inY] = [
      (x - corners[i - 1][0]) / inLength,
      (y - corners[i - 1][1]) / inLength,
    ]
    const [outX, outY] = [
      (corners[i + 1][0] - x) / outLength,
      (corners[i + 1][1] - y) / outLength,
    ]
    lineTo([x - inX * radius, y - inY * radius])
    pen = [x + outX * radius, y + outY * radius]
    path += `Q${x},${y} ${pen.join(',')}`
  }
  lineTo(corners[last])
  return path
}
