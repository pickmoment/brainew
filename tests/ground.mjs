// Aim at an actual world coordinate, including letterboxing, zoom and scroll.
export async function chooseSite(page, x, y, width = 264, height = 178, touch = false) {
  const canvas = page.locator('.td-field canvas')
  await canvas.waitFor()
  await page.locator('.td-field canvas[data-ready]').waitFor()
  const pos = await canvas.evaluate(
    (el, [x, y, width, height]) => {
      const rect = el.getBoundingClientRect()
      return {
        x: rect.left + ((x + Math.floor((el.width - width) / 2)) * rect.width) / el.width,
        y: rect.top + ((y + Math.floor((el.height - height) / 2)) * rect.height) / el.height,
      }
    },
    [x, y, width, height],
  )
  if (touch) await page.touchscreen.tap(pos.x, pos.y)
  else await page.mouse.click(pos.x, pos.y)
}
export async function ground(page, x, y, width = 264, height = 178) {
  await chooseSite(page, x, y, width, height)
  await page.locator('[data-td=build]').click()
  // The first build hides the difficulty controls and resizes the playing field.
  // Wait for its backing buffer and tower hit areas before aiming another tap.
  await page.waitForFunction(
    ([w, h]) => {
      const canvas = document.querySelector('.td-field canvas')
      const scale = Math.min(canvas.clientWidth / w, canvas.clientHeight / h)
      return (
        canvas.width === Math.round(canvas.clientWidth / scale) &&
        canvas.height === Math.round(canvas.clientHeight / scale)
      )
    },
    [width, height],
    { polling: 20, timeout: 2000 },
  )
}
