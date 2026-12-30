<template>
  <view v-if="available" class="family">
    <button v-if="!open" class="launch" @click="open=true">孩子的学习报告</button>
    <view v-else class="sheet">
      <view class="bar">
        <button class="close" @click="current ? current=null : open=false">{{current?'返回列表':'关闭'}}</button>
        <text class="report-text">学习报告</text>
      </view>
      <scroll-view scroll-y class="scroll">
        <view v-if="current" class="paper">
          <text class="title report-text">{{current.child}} · {{current.label}}</text>
          <text class="report-text">{{names[current.kind]}} · {{current.subject}} · {{current.teacher}}</text>
          <text class="report-text">{{current.classroom}} · {{current.period}}</text>
          <text class="report-text" v-for="(fact,i) in current.facts" :key="i">{{fact}}</text>
          <view v-for="(f,i) in current.fields" :key="i">
            <text class="title report-text">{{f.title}}</text><text class="report-text" selectable>{{f.body}}</text>
          </view>
          <button class="download" @click="download">保存报告</button>
        </view>
        <template v-else>
          <button v-for="x in rows" :key="x.id" class="entry" @click="current=x.report">
            <text class="title report-text">{{x.report.child}} · {{names[x.report.kind]}}</text>
            <text class="report-text">{{x.report.subject}} · {{x.report.label}}</text>
            <text class="report-text">{{x.report.period}} · {{x.report.teacher}}</text>
          </button>
        </template>
      </scroll-view>
    </view>
  </view>
</template>
<script setup>
import { ref,onMounted,onUnmounted } from 'vue'
import { familyReports } from '../api/familyReports.js'
import { session } from '../utils/session.js'
const names={EXAM:'考试报告',STAGE:'阶段学习报告',YEAR:'学年总结'}
const rows=ref([]),open=ref(false),current=ref(null),available=ref(false)
const owner=session()
let disposed=false
onMounted(async()=>{
  if(!owner)return
  try{
    const result=await familyReports()
    if(disposed||session()!==owner)return
    rows.value=result
    available.value=!!result.length
  }catch(e){
    if(!disposed && session()===owner && ![401,403].includes(e.code))
      uni.showToast({title:'报告读取失败，请刷新重试',icon:'none'})
  }
})
onUnmounted(()=>{disposed=true;rows.value=[];current.value=null})
function download(){
  if(owner!==session() || !current.value)return
  const d=current.value
  const body=[d.child+' · '+d.label,names[d.kind],d.subject,d.teacher,d.classroom,d.period,...d.facts,
    ...d.fields.flatMap(f=>[f.title,f.body])].join('\n\n')
  // #ifdef H5
  const link=document.createElement('a')
  link.href=URL.createObjectURL(new Blob(['\ufeff',body],{type:'text/plain;charset=utf-8'}))
  link.download='学习报告.txt'
  link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),1000)
  // #endif
  // #ifdef MP-WEIXIN
  const filePath=wx.env.USER_DATA_PATH+'/report-'+Date.now()+'.txt'
  const fs=wx.getFileSystemManager()
  fs.writeFile({filePath,data:body,encoding:'utf8',
    success(){
      const remove=()=>fs.unlink({filePath})
      if(owner!==session() || !wx.shareFileMessage){remove();return uni.showToast({title:'当前无法保存',icon:'none'})}
      wx.shareFileMessage({filePath,fileName:'学习报告.txt',complete:remove})
    },fail(){uni.showToast({title:'保存失败',icon:'none'})}})
  // #endif
}
</script>
<style scoped>
.launch,.entry{margin:14px auto;background:#edf4ff;color:#214c94;font-size:16px}
.sheet{position:fixed;inset:0;z-index:1200;background:#f2f6fa;color:#183552;text-align:left;line-height:1.7}
.bar{display:flex;align-items:center;gap:20px;padding:10px}
.close{font-size:15px;margin:0}
.scroll{height:calc(100vh - 85px)}
.paper,.entry{display:block;margin:12px;padding:16px;background:white;border-radius:14px;line-height:1.7;text-align:left;overflow-wrap:anywhere}
.report-text{display:block;white-space:pre-wrap;font-size:15px}
.title{font-size:18px;font-weight:bold;margin:14px 0 8px}
.download{margin-top:24px;color:white;background:#215ace}
</style>
