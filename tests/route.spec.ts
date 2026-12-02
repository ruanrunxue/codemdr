import {test,expect} from './fixture.ts'
test('知识目录和路线打开同一节课并在重启后续学',async({studio,page})=>{
  await studio.open();await studio.selectModel();await studio.importRepo()
  await page.getByRole('tab',{name:'学习路线'}).click()
  await page.getByRole('button',{name:'为何跳过文件？',exact:true}).click()
  await expect(page.getByText('隐藏标记决定文件能否被读取。',{exact:true})).toBeVisible()
  await page.getByRole('tab',{name:'知识目录'}).click()
  await page.getByRole('button',{name:'为何跳过文件？',exact:true}).click()
  await studio.restart();await studio.open()
  await page.getByRole('button',{name:/reader · one/}).click()
  await expect(page.getByText('隐藏标记决定文件能否被读取。',{exact:true})).toBeVisible()
})
