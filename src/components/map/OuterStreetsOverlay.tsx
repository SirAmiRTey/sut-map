import React from 'react';

export function OuterStreetsOverlay() {
  return (
    <>
      <img
        src="/map-assets/outer-streets.webp"
        alt=""
        width={1814}
        height={2871}
        decoding="async"
        draggable={false}
        className="pointer-events-none absolute inset-0 h-full w-full select-none"
        aria-hidden="true"
      />
      <svg
        data-testid="map-outer-streets"
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 1814 2871"
        className="sr-only"
        aria-hidden="true"
      >
        <text>خیابان آزادی</text>
        <text>خیابان شهید صادقی</text>
        <text>خیابان شهید قاسمی</text>
        <text>خیابان گلستان</text>
        <text>بن بست امید</text>
        <text>خیابان شهید غدیر</text>
      </svg>
    </>
  );
}
