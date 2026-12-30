<script>
export default {}
</script>
<style>
page {
  background: #f1f6fc;
  color: #142b4b;
  font-family: system-ui, sans-serif;
}
.screen {
  min-height: 100vh;
  /* #ifdef H5 */
  min-height: calc(100vh - var(--window-top, 0px) - var(--window-bottom, 0px));
  /* #endif */
  box-sizing: border-box;
  padding: 10vh 44rpx calc(48rpx + env(safe-area-inset-bottom));
  background: radial-gradient(ellipse at top right, #daefef, transparent 55%),
    linear-gradient(155deg, #e7efff, #f9fbff 70%);
}
.panel { max-width: 440px; margin: 0 auto; }
.card {
  background: #fff;
  padding: 44rpx 38rpx;
  border-radius: 36rpx;
  box-shadow: 0 18rpx 64rpx rgba(23,61,109,.08);
}
.heading { font-size: 46rpx; font-weight: 700; }
.caption { color: #526783; font-size: 28rpx; line-height: 1.6; }
.action {
  background: #175ac5;
  color: white;
  border-radius: 24rpx;
  font-size: 32rpx;
  font-weight: 600;
  margin-top: 40rpx;
  line-height: 100rpx;
}
button { min-height: 44px; }
button::after { border: 0; }
button.action[disabled] { background: #d6e3f7; color: #405b81; }
@media (max-height: 600px) { .screen { padding-top: 32rpx; } }
.work { max-width: 640px; margin: auto; padding: 24rpx 30rpx calc(60rpx + env(safe-area-inset-bottom)); font-size: 30rpx; line-height: 1.6; overflow-wrap: anywhere; }
.work .sheet { background: white; padding: 28rpx; border-radius: 26rpx; margin-bottom: 22rpx; }
.work .section { font-size: 34rpx; font-weight: 650; margin: 24rpx 0 18rpx; }
.work .row { display: flex; align-items: center; justify-content: space-between; gap: 8rpx; }
.work .tag { background: #e6f5f3; color: #10645d; padding: 6rpx 16rpx; border-radius: 12rpx; font-size: 26rpx; }
.work .search { padding: 0 24rpx; background: white; border-radius: 22rpx; margin: 20rpx 0; min-height: 46px; }
.work .link, .work .pick { color: #175ac5; background: transparent; margin: 0; font-size: 28rpx; padding: 0 10rpx; line-height: 44px; min-width: 44px; }
.work .filter-bar { gap: 16rpx; margin-bottom: 22rpx; }
.work .filter-bar .search { min-width: 0; flex: 1; margin: 0; }
.work .filter-bar .link { flex: none; padding: 0 20rpx; border-radius: 20rpx; background: #e3edff; }
.work .link[disabled] { color: #687a94; }
.work .pick { font-weight: 600; }
.work .detail { white-space: pre-wrap; padding: 24rpx; background: #e8f0fc; margin: 18rpx 0; border-radius: 18rpx; }
</style>
