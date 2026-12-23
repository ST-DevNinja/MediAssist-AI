import React, { useEffect, useRef } from 'react'

/**
 * 60 FPS 3D Canvas rendering a rotating DNA Double Helix + clinical neural particle field
 * with true 3D perspective projection and mouse parallax.
 */
export const Scene3DBackground: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    let animId = 0
    let width = (canvas.width = window.innerWidth)
    let height = (canvas.height = window.innerHeight)
    let mouseX = 0
    let mouseY = 0
    let angle = 0

    const onResize = () => {
      if (!canvas) return
      width = canvas.width = window.innerWidth
      height = canvas.height = window.innerHeight
    }
    const onMouseMove = (e: MouseEvent) => {
      mouseX = (e.clientX / width - 0.5) * 0.45
      mouseY = (e.clientY / height - 0.5) * 0.35
    }

    window.addEventListener('resize', onResize)
    window.addEventListener('mousemove', onMouseMove)

    // Ambient 3D floating particles
    const stars = Array.from({ length: 75 }, () => ({
      x: (Math.random() - 0.5) * 1400,
      y: (Math.random() - 0.5) * 900,
      z: Math.random() * 700 + 100,
      r: Math.random() * 2 + 0.8,
      color: Math.random() > 0.4 ? '16, 185, 129' : '59, 130, 246',
    }))

    const project = (x: number, y: number, z: number) => {
      const fov = 620
      const scale = fov / (fov + z)
      return {
        px: width * 0.72 + x * scale,
        py: height * 0.48 + y * scale,
        scale,
      }
    }

    const render = () => {
      ctx.clearRect(0, 0, width, height)
      angle += 0.014

      // 1. 3D Perspective Holographic Horizon Grid (bottom floor)
      const horizonY = height * 0.72
      const gridLines = 14
      ctx.strokeStyle = 'rgba(16, 185, 129, 0.08)'
      ctx.lineWidth = 1
      for (let g = -gridLines; g <= gridLines; g++) {
        const bx = width * 0.5 + g * 120 + mouseX * 140
        const tx = width * 0.5 + g * 24 + mouseX * 40
        ctx.beginPath()
        ctx.moveTo(tx, horizonY)
        ctx.lineTo(bx, height)
        ctx.stroke()
      }
      for (let h = 1; h <= 6; h++) {
        const progress = Math.pow(h / 6, 1.7)
        const gy = horizonY + progress * (height - horizonY)
        ctx.beginPath()
        ctx.moveTo(0, gy)
        ctx.lineTo(width, gy)
        ctx.strokeStyle = `rgba(56, 189, 248, ${0.03 + progress * 0.06})`
        ctx.stroke()
      }

      // 2. Ambient 3D neural particles + synapse edges
      const projectedStars: Array<{ sx: number; sy: number; alpha: number }> = []
      for (const s of stars) {
        s.z -= 0.7
        if (s.z < 60) s.z = 800
        const fov = 600
        const sc = fov / (fov + s.z)
        const sx = width * 0.5 + (s.x + mouseX * 180) * sc
        const sy = height * 0.5 + (s.y + mouseY * 140) * sc
        const alpha = Math.max(0.08, Math.min(0.65, 1 - s.z / 820))
        projectedStars.push({ sx, sy, alpha })
        ctx.beginPath()
        ctx.arc(sx, sy, s.r * sc * 1.4, 0, Math.PI * 2)
        ctx.fillStyle = `rgba(${s.color}, ${alpha})`
        ctx.fill()
      }
      for (let i = 0; i < projectedStars.length; i++) {
        for (let j = i + 1; j < projectedStars.length; j++) {
          const d = Math.hypot(
            projectedStars[i].sx - projectedStars[j].sx,
            projectedStars[i].sy - projectedStars[j].sy
          )
          if (d < 110) {
            ctx.beginPath()
            ctx.moveTo(projectedStars[i].sx, projectedStars[i].sy)
            ctx.lineTo(projectedStars[j].sx, projectedStars[j].sy)
            ctx.strokeStyle = `rgba(45, 212, 191, ${(1 - d / 110) * 0.12})`
            ctx.lineWidth = 0.8
            ctx.stroke()
          }
        }
      }

      // 2. 3D Rotating DNA Double Helix (right-side hero centerpiece)
      const pairs = 26
      const helixHeight = 460
      const radius = 92
      const rotX = mouseY * 0.7

      for (let i = 0; i < pairs; i++) {
        const t = i * 0.34 + angle
        const rawY = (i / (pairs - 1) - 0.5) * helixHeight

        const x1 = Math.cos(t) * radius
        const z1 = Math.sin(t) * radius + 220
        const x2 = Math.cos(t + Math.PI) * radius
        const z2 = Math.sin(t + Math.PI) * radius + 220

        // Apply gentle 3D X-tilt from mouse
        const y1 = rawY * Math.cos(rotX) - (z1 - 220) * Math.sin(rotX)
        const y2 = rawY * Math.cos(rotX) - (z2 - 220) * Math.sin(rotX)

        const p1 = project(x1 + mouseX * 120, y1, z1)
        const p2 = project(x2 + mouseX * 120, y2, z2)

        const depthAlpha1 = Math.max(0.2, Math.min(0.95, 1 - (z1 - 100) / 300))
        const depthAlpha2 = Math.max(0.2, Math.min(0.95, 1 - (z2 - 100) / 300))

        // Base-pair rung
        ctx.beginPath()
        ctx.moveTo(p1.px, p1.py)
        ctx.lineTo(p2.px, p2.py)
        ctx.strokeStyle = `rgba(45, 212, 191, ${Math.min(depthAlpha1, depthAlpha2) * 0.32})`
        ctx.lineWidth = 1.4
        ctx.stroke()

        // Strand A node (Emerald)
        ctx.beginPath()
        ctx.arc(p1.px, p1.py, 4.8 * p1.scale, 0, Math.PI * 2)
        ctx.fillStyle = `rgba(16, 185, 129, ${depthAlpha1})`
        ctx.fill()

        // Strand B node (Blue/Cyan)
        ctx.beginPath()
        ctx.arc(p2.px, p2.py, 4.8 * p2.scale, 0, Math.PI * 2)
        ctx.fillStyle = `rgba(56, 189, 248, ${depthAlpha2})`
        ctx.fill()
      }

      animId = requestAnimationFrame(render)
    }

    animId = requestAnimationFrame(render)
    return () => {
      cancelAnimationFrame(animId)
      window.removeEventListener('resize', onResize)
      window.removeEventListener('mousemove', onMouseMove)
    }
  }, [])

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 opacity-85"
    />
  )
}

export default Scene3DBackground
