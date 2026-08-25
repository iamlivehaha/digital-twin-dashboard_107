<script setup lang="ts">
</script>

<template>
  <div class="factory-view">
    <!-- 空白透明区域，供 UE 3D 场景叠加 -->
  </div>
</template>

<style scoped>
.factory-view {
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  background: transparent;
  border: none;
  position: relative;
}

.factory-view::before,
.factory-view::after {
  display: none;
}
</style>
