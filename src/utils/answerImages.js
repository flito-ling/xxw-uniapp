// 大图在微信端只把内存地址交给视图层，退出答卷或切换卡页即释放。
export function imageUrl(data,mime){
  // #ifdef MP-WEIXIN
  if(typeof wx!=='undefined' && wx.createBufferURL && wx.revokeBufferURL)return wx.createBufferURL(data)
  // #endif
  return 'data:'+mime+';base64,'+uni.arrayBufferToBase64(data)
}
export function releaseImage(url){
  // #ifdef MP-WEIXIN
  if(url && !url.startsWith('data:') && typeof wx!=='undefined' && wx.revokeBufferURL)wx.revokeBufferURL(url)
  // #endif
}
