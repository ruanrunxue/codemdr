import {test,expect} from './fixture.ts'
test('从浏览器选择 Pi 模型并阅读当前仓库的初步概览',async({studio,page})=>{
  await studio.open()
  await page.getByRole('button',{name:'教学模型',exact:true}).click()
  await page.getByLabel('可用模型').selectOption({label:'fixture / reader'})
  await page.getByRole('button',{name:'使用此模型'}).click()
  await expect(page.getByRole("dialog")).toBeHidden()
  await studio.importRepo()
  await expect(page.getByText(/Reader 帮助开发者读取文件/)).toBeVisible()
})
