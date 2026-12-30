import { modes } from './attempt.js'

export const submittedPhoto = row => (row.submitted_modes || '').split(',').includes('PHOTO')
export function canPhoto(ctx,row){
  return ['FORMAL_EXAM','CLASSROOM_PRACTICE'].includes(row.exam_type) &&
    row.status==='ONGOING' && !row.previous_enrollment && modes(row).includes('PHOTO') && !submittedPhoto(row) &&
    ['exam:read','exam:history','exam:answers','exam:collect','exam:photo','question:read','question:asset'].every(ctx.can)
}
function integer(value){
  if(!/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(Number(value)))throw new Error('答卷编号异常')
  return Number(value)
}

// 微信相机和相册均可能令页面短暂进入后台。调用方在返回后核对身份和题目。
export function choosePicture(scan=false){
  return new Promise((resolve,reject)=>uni.chooseImage({
    count:1, sizeType:[scan?'original':'compressed'], sourceType:['camera','album'],
    success:r=>{
      const file=r.tempFiles?.[0], path=r.tempFilePaths?.[0] || file?.path
      const mb=scan?100:10
      if(!path || !(file?.size>0 && file.size<=mb*1024*1024))
        return reject(new Error('照片为空或超过 '+mb+' MB，请重新选择'))
      if(file.type && file.type!=='image' && !/^image\/(jpe?g|png)$/i.test(file.type))
        return reject(new Error('请选择 JPG 或 PNG 照片'))
      resolve({path,size:file.size})
    },
    fail:e=>/cancel/i.test(e.errMsg)?resolve(null):reject(new Error('无法读取照片，请检查相机或相册授权'))
  }))
}

export async function uploadAnswer(ctx,history,picture){
  if(!ctx.can('question:read') || !ctx.can('question:asset'))throw new Error('当前账号不能上传作答图片')
  if(!picture.path || !(picture.size>0 && picture.size<=10485760))throw new Error('请选择不超过 10 MB 的照片')
  const asset=await ctx.call('question:asset','/question-assets?context_type=EXAM_HISTORY&scope=ANSWER&context_id='+integer(history),
    undefined,'POST',false,picture.path)
  if(typeof asset?.asset_id!=='string'||!asset.asset_id)throw new Error('上传结果异常')
  return asset.asset_id
}

export function attachPicture(answer,asset){
  const ids=answer?.asset_ids || []
  if(ids.length>=10)throw new Error('每个简答小问最多上传 10 张图片')
  if(ids.includes(asset))throw new Error('已添加这张图片')
  return {kind:'text',text:answer?.text || '',asset_ids:[...ids,asset]}
}

// 已成功上传的页面只在同一答卷、同一份本地草稿中复用。最后一次 PUT 之后必须回读。
export async function sendPhotos(ctx,row,pages,progress,active){
  function check(){
    if(!active() || !canPhoto(ctx,row))throw new Error('请重新核对身份、交卷权限和时间')
  }
  check()
  if(!pages.length || pages.some(p=>!p.path || !(p.size>0 && p.size<=10*1024*1024)))
    throw new Error('请选择每页不超过 10 MB 的照片')
  const draft=await ctx.call('exam:collect','/exam/v2/'+integer(row.id)+'/photo-history',{})
  const id=integer(draft.history_id)
  if(!Number.isSafeInteger(draft.row_version) || draft.row_version<0)throw new Error('答卷版本异常')
  const asset_ids=[]
  for(const [i,page] of pages.entries()){
    check()
    progress('正在上传第 '+(i+1)+' / '+pages.length+' 页')
    if(page.history!==id || !page.asset){
      page.asset=await uploadAnswer(ctx,id,page)
      page.history=id
    }
    asset_ids.push(page.asset)
  }
  check()
  if(new Set(asset_ids).size!==pages.length)throw new Error('存在重复页面，请重新选择')
  progress('照片已上传，正在交卷')
  await ctx.call('exam:photo','/exam/v2/histories/'+id+'/paper-images',{expected_version:draft.row_version,asset_ids},'PUT')
}
