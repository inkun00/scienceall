import React, { useRef } from 'react';
import './power-controls.css';

const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
const handleStyle = (p) => ({ left: p.x / 4 + '%', top: p.y / 2 + '%' });

function boardPoint(event) {
  const bounds = event.currentTarget.parentElement.getBoundingClientRect();
  return { x: clamp((event.clientX - bounds.left) * 400 / bounds.width, 5, 395),
    y: clamp((event.clientY - bounds.top) * 200 / bounds.height, 5, 195) };
}

export function PowerControls({ layout, state, onChange, onPreview }) {
  const held = useRef(null);
  const plug = state.plugPose ?? (state.connected ? layout.socket : state.restPose ?? layout.rest);
  function takePlug(event) {
    if (event.button !== 0 || held.current) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const grab = boardPoint(event);
    held.current = { part: 'plug', id: event.pointerId, dx: plug.x - grab.x, dy: plug.y - grab.y, startedConnected: state.connected };
  }
  function plugPoint(event, grip) {
    const point = boardPoint(event);
    const { outlet, socket, rest } = layout;
    const length = Math.max(Math.hypot(socket.x - outlet.x, socket.y - outlet.y), Math.hypot(rest.x - outlet.x, rest.y - outlet.y)) + 25;
    const dx = point.x + grip.dx - outlet.x, dy = point.y + grip.dy - outlet.y;
    const scale = Math.min(1, length / (Math.hypot(dx, dy) || 1));
    return { x: clamp(outlet.x + dx * scale, 8, 392), y: clamp(outlet.y + dy * scale, 8, 191) };
  }
  function movePlug(event) {
    const grip = held.current;
    if (grip?.part !== 'plug' || grip.id !== event.pointerId) return;
    const point = plugPoint(event, grip);
    if (Math.hypot(point.x - layout.socket.x, point.y - layout.socket.y) > 9 && state.connected) onChange({ connected: false });
    onPreview(point);
  }
  function releasePlug(event) {
    const grip = held.current;
    if (grip?.part !== 'plug' || grip.id !== event.pointerId) return;
    const p = plugPoint(event, grip);
    held.current = null;
    const connected = Math.hypot(p.x - layout.socket.x, p.y - layout.socket.y) <= 11;
    const restPose = { x: p.x, y: clamp(p.y, layout.rest.y - 5, layout.rest.y + 4) };
    onChange(connected ? { connected } : { connected, restPose });
    onPreview(null);
  }
  function cancel(event) {
    const grip = held.current;
    if (!grip || grip.id !== event.pointerId) return;
    held.current = null;
    if (grip.part === 'plug') {
      onChange({ connected: grip.startedConnected });
      onPreview(null);
    }
  }
  function graspDial(event) {
    if (event.button !== 0 || held.current) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const p = boardPoint(event);
    held.current = { part: 'dial', id: event.pointerId, last: p, power: state.power };
  }
  function turn(event) {
    const grip = held.current;
    if (grip?.part !== 'dial' || grip.id !== event.pointerId) return;
    const p = boardPoint(event);
    const ax = grip.last.x - layout.dial.x, ay = grip.last.y - layout.dial.y;
    const bx = p.x - layout.dial.x, by = p.y - layout.dial.y;
    const travel = Math.hypot(p.x - grip.last.x, p.y - grip.last.y);
    if (!travel) return;
    const change = Math.min(Math.hypot(ax, ay), Math.hypot(bx, by)) > 2
      ? Math.atan2(ax * by - ay * bx, ax * bx + ay * by) * 75 / Math.PI
      : (p.x - grip.last.x + grip.last.y - p.y) * 2;
    grip.power = clamp(grip.power + change, 0, 100);
    grip.last = p;
    const power = Math.round(grip.power / 5) * 5;
    if (power !== state.power) onChange({ power });
  }
  return <div className="appliance-parts" role="group" aria-label={layout.label}>
    <button type="button" className="appliance-part appliance-plug" style={handleStyle(plug)}
      aria-label={layout.label + ' 플러그'} aria-pressed={state.connected}
      title="플러그를 잡아 콘센트에 꽂거나 빼세요. 키보드에서는 Enter로 조작해요."
      onPointerDown={takePlug} onPointerMove={movePlug} onPointerUp={releasePlug}
      onPointerCancel={cancel} onLostPointerCapture={cancel}
      onClick={event => { if (event.detail === 0) onChange({ connected: !state.connected }); }} />
    <button type="button" className="appliance-part" style={handleStyle(layout.rocker)}
      aria-label={layout.label + ' 전원 스위치'} aria-pressed={state.on} title="전원 스위치"
      onClick={() => onChange({ on: !state.on })} />
    <button type="button" className="appliance-part appliance-dial" role="slider" style={handleStyle(layout.dial)}
      aria-label={layout.label + ' 출력 손잡이'} aria-valuemin={0} aria-valuemax={100}
      aria-valuenow={state.power} aria-valuetext={state.power + '%'} title="손잡이를 돌려 출력을 조절하세요."
      onPointerDown={graspDial} onPointerMove={turn} onPointerCancel={cancel} onLostPointerCapture={cancel}
      onPointerUp={event => { if (held.current?.part === 'dial' && held.current.id === event.pointerId) { turn(event); held.current = null; } }}
      onKeyDown={event => {
        const changes = { ArrowRight: 5, ArrowUp: 5, ArrowLeft: -5, ArrowDown: -5, Home: -100, End: 100 };
        if (!(event.key in changes)) return;
        event.preventDefault();
        onChange({ power: clamp(state.power + changes[event.key], 0, 100) });
      }} />
  </div>;
}
