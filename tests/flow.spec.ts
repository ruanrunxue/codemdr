import {test,expect} from './fixture.ts'
test('静态流程两条分支、步进和局部待确认仍可核查',async({studio,page})=>{
 await studio.open();await studio.selectModel();await studio.importRepo()
 await page.getByRole('button',{name:'为何跳过文件？',exact:true}).click()
 await expect(page.locator('.tl-container')).toBeVisible({timeout:20000})
 await expect(page.getByText('检查标记 → 隐藏 → 跳过文件')).toBeVisible()
 await expect(page.getByText('检查标记 → 可见 → 读取文件')).toBeVisible()
 await page.getByRole('button',{name:'下一步',exact:true}).click()
 await expect(page.getByLabel('当前步骤')).toContainText('命中条件后跳过')
 await page.getByRole('button',{name:'打开当前步骤源码'}).click()
 await expect(page.locator('[aria-current="location"]')).toContainText("return 'skip'")
 await expect(page.getByText('外部配置 的源码位置待确认')).toBeVisible()
})
