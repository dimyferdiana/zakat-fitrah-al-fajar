import { test, expect } from '@playwright/test'

test('gambar, PDF, dan thermal menyajikan identitas koreksi', async ({ page }) => {
  await page.goto('/login')
  const result=await page.evaluate(async()=>{const fixture=await import('/tests/browser/qurban-document-artifact-fixture.tsx');return fixture.renderArtifact()})
  expect(result.text).toContain('Nama Koreksi Uji')
  expect(result.text).toContain('Koreksi #17')
  expect(result.text).toContain('Kupon Distribusi Daging Qurban')
  expect(result.pngHeader).toEqual([137,80,78,71,13,10,26,10])
  expect(result.imageBytes).toBeGreaterThan(1000)
  expect(result.pdfHeader).toBe('%PDF')
  expect(result.pdfBytes).toBeGreaterThan(1000)
  expect(result.thermalHtml).toContain('Nama Koreksi Uji')
  expect(result.thermalHtml).toContain('Koreksi #17')
})
