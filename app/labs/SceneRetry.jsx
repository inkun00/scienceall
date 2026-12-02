import React from 'react';

export function SceneRetry({ onRetry }) {
  return <div className="scene-retry" role="status">
    <p>3D 실험대를 열지 못했어요. 브라우저의 그래픽 가속을 확인하고 다시 열어 주세요.</p>
    <button type="button" className="button light small" onClick={onRetry}>3D 장면 다시 열기</button>
  </div>;
}
