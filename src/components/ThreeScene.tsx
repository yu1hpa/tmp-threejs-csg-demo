'use client';

import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Brush, Evaluator, SUBTRACTION, } from 'three-bvh-csg';
import { OrbitControls } from 'three-stdlib';

const ThreeScene: React.FC = () => {
  const mountRef = useRef<HTMLDivElement>(null);
  const [controls, setControls] = useState<OrbitControls | null>(null);
  const [camera, setCamera] = useState<THREE.PerspectiveCamera | null>(null);

  useEffect(() => {
    const currentMountRef = mountRef.current;
    if (!currentMountRef) {
      return;
    }

    // シーンのセットアップ
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x263238);

    const cam = new THREE.PerspectiveCamera(
      75,
      window.innerWidth / window.innerHeight,
      0.1,
      1000
    );
    setCamera(cam);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    currentMountRef.appendChild(renderer.domElement);

    // マウス操作のためのOrbitControls
    const orbitControls = new OrbitControls(cam, renderer.domElement);
    orbitControls.enableDamping = true;
    orbitControls.dampingFactor = 0.05;
    orbitControls.screenSpacePanning = false;
    orbitControls.minDistance = 3;
    orbitControls.maxDistance = 50;
    setControls(orbitControls);

    // ライティング
    const ambientLight = new THREE.AmbientLight(0x404040, 0.6);
    scene.add(ambientLight);

    const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8);
    directionalLight.position.set(10, 10, 5);
    directionalLight.castShadow = true;
    scene.add(directionalLight);

    // 座標軸の追加
    const axesHelper = new THREE.AxesHelper(5);
    axesHelper.setColors(new THREE.Color(0xff0000), new THREE.Color(0x0000ff), new THREE.Color(0x00ff00)); // X:赤, Y:青, Z:緑
    scene.add(axesHelper);

    // グリッドの追加（中心線は手動で色付け）
    const gridHelper = new THREE.GridHelper(10, 10, 0x444444, 0x444444);
    scene.add(gridHelper);

    // 軸に合わせた色付き中心線の追加
    const centerLineMaterialX = new THREE.LineBasicMaterial({ color: 0xff0000 }); // X軸は赤
    const centerLineGeometryX = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(-5, 0, 0),
        new THREE.Vector3(5, 0, 0),
    ]);
    const centerLineX = new THREE.Line(centerLineGeometryX, centerLineMaterialX);
    scene.add(centerLineX);

    const centerLineMaterialZ = new THREE.LineBasicMaterial({ color: 0x00ff00 }); // Z軸は緑
    const centerLineGeometryZ = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, 0, -5),
        new THREE.Vector3(0, 0, 5),
    ]);
    const centerLineZ = new THREE.Line(centerLineGeometryZ, centerLineMaterialZ);
    scene.add(centerLineZ);

    // ボックスジオメトリの作成
    const boxGeometry = new THREE.BoxGeometry(4, 4, 4);
    const boxMaterial = new THREE.MeshLambertMaterial({ color: 0x00ff88 });

    // 切断面の作成（傾斜）
    const planeGeometry = new THREE.PlaneGeometry(8, 8);
    const planeMaterial = new THREE.MeshLambertMaterial({ 
      color: 0xff4444, 
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.5
    });

    // 切断面の位置と回転
    const cuttingPlane = new THREE.Mesh(planeGeometry, planeMaterial);
    cuttingPlane.rotation.x = Math.PI / 6; // 30度
    cuttingPlane.position.set(0, 5, 0);
    scene.add(cuttingPlane);

    // 法線ベクトルの可視化
    const normalVector = new THREE.Vector3();
    cuttingPlane.getWorldDirection(normalVector);
    normalVector.negate(); // 平面から「上」を向くように反転

    const arrowHelper = new THREE.ArrowHelper(
      normalVector,
      cuttingPlane.position,
      3,
      0xffff00,
      1,
      0.5
    );
    scene.add(arrowHelper);

    // CSG操作
    const evaluator = new Evaluator();
    
    // ジオメトリからブラシを作成
    const boxBrush = new Brush(boxGeometry);
    boxBrush.position.set(0, 2, 0); // ボックスの底面がy=0になるように位置を設定
    boxBrush.updateMatrixWorld();

    // 大きなボックスを使用して切断ボリュームを作成
    const cuttingBoxSize = 20; // スライス対象より十分に大きいサイズ
    const cuttingBoxGeometry = new THREE.BoxGeometry(cuttingBoxSize, cuttingBoxSize, cuttingBoxSize);
    const cuttingBrush = new Brush(cuttingBoxGeometry);
    
    // 切断ブラシを回転させて切断面に合わせる
    cuttingBrush.rotation.copy(cuttingPlane.rotation);
    cuttingBrush.position.copy(cuttingPlane.position);
    
    // 切断ブラシを平面の法線ベクトルに沿ってサイズの半分だけ移動
    // これにより、cuttingBrushの「片面」がcuttingPlaneと正確に一致します。
    cuttingBrush.position.addScaledVector(normalVector, cuttingBoxSize / 2);
    
    cuttingBrush.updateMatrixWorld();

    // 減算を実行（ボックスから切断ボリュームを削除）
    const result = evaluator.evaluate(boxBrush, cuttingBrush, SUBTRACTION);
    result.material = boxMaterial;
    result.castShadow = true;
    result.receiveShadow = true;
    scene.add(result);

    // カメラの位置
    cam.position.set(8, 6, 8);
    cam.lookAt(0, 0, 0);

    // アニメーションループ
    const animate = () => {
      requestAnimationFrame(animate);
      
      // スムーズなダンピングのためにコントロールを更新
      orbitControls.update();
      
      renderer.render(scene, cam);
    };

    animate();

    // ウィンドウリサイズの処理
    const handleResize = () => {
      cam.aspect = window.innerWidth / window.innerHeight;
      cam.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    };

    window.addEventListener('resize', handleResize);

    // クリーンアップ
    return () => {
      window.removeEventListener('resize', handleResize);
      orbitControls.dispose();
      if (currentMountRef && renderer.domElement) {
        currentMountRef.removeChild(renderer.domElement);
      }
      renderer.dispose();
    };
  }, []);

  const setCameraView = (position: [number, number, number], target: [number, number, number] = [0, 0, 0]) => {
    if (!camera || !controls) return;
    
    camera.position.set(...position);
    controls.target.set(...target);
    controls.update();
  };

  return (
    <div className="relative w-full h-screen">
      <div ref={mountRef} className="w-full h-screen" />
      
      {/* カメラコントロールボタン */}
      <div className="absolute top-4 left-4 flex flex-col gap-2">
        <button
          onClick={() => setCameraView([8, 6, 8])}
          className="px-3 py-2 bg-blue-500 text-white rounded hover:bg-blue-600 text-sm"
        >
          Front View
        </button>
        <button
          onClick={() => setCameraView([10, 0, 0])}
          className="px-3 py-2 bg-red-500 text-white rounded hover:bg-red-600 text-sm"
        >
          Side View
        </button>
        <button
          onClick={() => setCameraView([0, 10, 0])}
          className="px-3 py-2 bg-blue-500 text-white rounded hover:bg-blue-600 text-sm"
        >
          Top View
        </button>
        <button
          onClick={() => setCameraView([0, 0, 10])}
          className="px-3 py-2 bg-green-500 text-white rounded hover:bg-green-600 text-sm"
        >
          Front Z
        </button>
      </div>

      {/* 軸ラベル */}
      <div className="absolute bottom-4 right-4 text-white text-sm bg-black bg-opacity-50 p-2 rounded">
        <div className="text-red-400">X: Red</div>
        <div className="text-blue-400">Y: Blue</div>
        <div className="text-green-400">Z: Green</div>
      </div>
    </div>
  );
};

export default ThreeScene;
