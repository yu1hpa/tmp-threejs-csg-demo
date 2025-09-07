'use client';

import type { Vec3 } from '@/types/type';
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Brush, Evaluator, SUBTRACTION } from 'three-bvh-csg';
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

    // グリッドの追加
    const gridHelper = new THREE.GridHelper(10, 10, 0x444444, 0x444444);
    scene.add(gridHelper);

    // ボックスジオメトリの作成
    const boxGeometry = new THREE.BoxGeometry(4, 4, 4);
    const boxMaterial = new THREE.MeshLambertMaterial({ color: 0x00ff88 });


    // 任意の2点を定義 (Y=0平面上)
    const point1: Vec3 = [-3, 0, 0];
    const point2: Vec3 = [3, 0, -4];

    const p1Vec = new THREE.Vector3(...point1);
    const p2Vec = new THREE.Vector3(...point2);

    // 2点を結ぶ直線を可視化
    const lineGeometry = new THREE.BufferGeometry().setFromPoints([p1Vec, p2Vec]);
    const lineMaterial = new THREE.LineBasicMaterial({ color: 0xffff00 });
    const line = new THREE.Line(lineGeometry, lineMaterial);
    scene.add(line);

    // 切断面を定義
    const planeGeometry = new THREE.PlaneGeometry(12, 12);
    // ジオメトリの原点を、中心から底辺の中央に移動させる
    planeGeometry.translate(0, planeGeometry.parameters.height / 2, 0);

    const planeMaterial = new THREE.MeshLambertMaterial({
      color: 0xff4444,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.5,
    });
    const cuttingPlane = new THREE.Mesh(planeGeometry, planeMaterial);

    // 2点の中点を計算
    const midPoint = new THREE.Vector3().addVectors(p1Vec, p2Vec).multiplyScalar(0.5);
    
    // 2点間の方向ベクトル（回転軸になる）
    const axis = new THREE.Vector3().subVectors(p2Vec, p1Vec).normalize();
    
    // まず、線分に垂直な平面の法線ベクトルを計算
    const up = new THREE.Vector3(0, 1, 0);
    const initialNormal = new THREE.Vector3().crossVectors(axis, up).normalize();
    if (initialNormal.lengthSq() === 0) {
      const forward = new THREE.Vector3(0, 0, 1);
      initialNormal.crossVectors(axis, forward).normalize();
    }

    // 切断面の位置を線分の中点に設定（ジオメトリをtranslateしたので、これで底辺が一致する）
    cuttingPlane.position.copy(midPoint);
    // 初期向きを設定
    cuttingPlane.lookAt(midPoint.clone().add(initialNormal));

    // 線分を軸として30度傾ける
    const angle = Math.PI / 6; // 30度
    const quaternion = new THREE.Quaternion().setFromAxisAngle(axis, angle);
    cuttingPlane.applyQuaternion(quaternion);
    scene.add(cuttingPlane);

    // 回転後の最終的な法線ベクトルを取得
    const finalNormal = new THREE.Vector3();
    cuttingPlane.getWorldDirection(finalNormal);
    finalNormal.negate(); // 平面の表から裏を向いているため反転

    // 法線ベクトルの可視化（矢印の始点も平面の底辺＝線分の中点に合わせる）
    const arrowHelper = new THREE.ArrowHelper(finalNormal, midPoint, 3, 0xffff00, 1, 0.5);
    scene.add(arrowHelper);

    // CSG操作
    const evaluator = new Evaluator();
    const boxBrush = new Brush(boxGeometry);
    boxBrush.position.set(0, 2, 0); // ボックスの底面がy=0になるように位置を設定
    boxBrush.updateMatrixWorld();

    const cuttingBoxSize = 20;
    const cuttingBoxGeometry = new THREE.BoxGeometry(cuttingBoxSize, cuttingBoxSize, cuttingBoxSize);
    const cuttingBrush = new Brush(cuttingBoxGeometry);

    // 切断ブラシを「傾けた後」の切断面に合わせる
    cuttingBrush.rotation.copy(cuttingPlane.rotation);
    cuttingBrush.position.copy(cuttingPlane.position);
    
    // 切断ブラシを平面の法線ベクトルに沿ってサイズの半分だけ移動
    cuttingBrush.position.addScaledVector(finalNormal, cuttingBoxSize / 2);
    cuttingBrush.updateMatrixWorld();

    // 減算を実行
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
          Default View
        </button>
        <button
          onClick={() => setCameraView([10, 2, 0])}
          className="px-3 py-2 bg-red-500 text-white rounded hover:bg-red-600 text-sm"
        >
          Side View (X)
        </button>
        <button
          onClick={() => setCameraView([0, 10, 0])}
          className="px-3 py-2 bg-blue-500 text-white rounded hover:bg-blue-600 text-sm"
        >
          Top View (Y)
        </button>
        <button
          onClick={() => setCameraView([0, 2, 10])}
          className="px-3 py-2 bg-green-500 text-white rounded hover:bg-green-600 text-sm"
        >
          Front View (Z)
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
