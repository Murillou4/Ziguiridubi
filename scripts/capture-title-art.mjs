import { writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

// Execute com o servidor Vite de desenvolvimento aberto.
const devUrl = process.argv[2] ?? 'http://127.0.0.1:5173/';
const browser = await chromium.launch();

try {
  const page = await browser.newPage();
  await page.goto(devUrl, { waitUntil: 'domcontentloaded' });

  const covers = await page.evaluate(async () => {
    const [{ paintAirship }, { drawBigTree, drawSmallTree }, { drawWarehouse }] = await Promise.all([
      import('/src/rendering/airship-art.ts'),
      import('/src/rendering/world-trees.ts'),
      import('/src/rendering/world-props.ts')
    ]);

    const scene = document.createElement('canvas');
    scene.width = 1600;
    scene.height = 1000;
    const ctx = scene.getContext('2d', { alpha: false });

    function fill(path, color) {
      ctx.fillStyle = color;
      ctx.fill(new Path2D(path));
    }

    function stroke(path, color, width = 1) {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.stroke(new Path2D(path));
    }

    let seed = 78;
    function random() {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    }

    const sky = ctx.createLinearGradient(0, 0, 1530, 925);
    sky.addColorStop(0, '#102e3c');
    sky.addColorStop(.36, '#264d58');
    sky.addColorStop(.76, '#547c7a');
    sky.addColorStop(1, '#898779');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, 1600, 1000);

    const haze = ctx.createRadialGradient(1179, 352, 82, 1179, 352, 610);
    haze.addColorStop(0, '#e8b97888');
    haze.addColorStop(.43, '#dfbf8c29');
    haze.addColorStop(1, '#e0b88c00');
    ctx.fillStyle = haze;
    ctx.fillRect(0, 0, 1600, 1000);

    ctx.fillStyle = '#e4c394';
    ctx.beginPath();
    ctx.arc(1179, 352, 151, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#f1d3a052';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(1179, 352, 157, 0, Math.PI * 2);
    ctx.stroke();

    for(let i=0; i<102; i++) {
      const x = random()*1600, y = random()*447;
      if(Math.hypot(x-1179,y-352)<210) continue;
      const r = .4+random()*1.7;
      ctx.fillStyle=i%3?'#ffeaca85':'#ffebc0ba';
      ctx.beginPath();ctx.arc(x,y,r*.68,0,Math.PI*2);ctx.fill();
      if(i%9===0) {
        ctx.fillRect(x-.5,y-r*3,1,r*6);
        ctx.fillRect(x-r*2,y-.6,r*4,1);
      }
    }
    // Wisps cross the sun behind the gas bag.
    fill('M1215 278Q1243 269 1287 268T1398 247Q1422 227 1450 235Q1466 208 1503 220Q1514 210 1531 221L1600 223V233Q1522 229 1490 242T1361 263Z M710 317Q754 312 787 288Q810 266 839 275Q853 250 880 262Q886 252 917 262L955 264Q898 265 850 284Z','#ffde9f60');
    stroke('M1289 281Q1375 271 1412 260 M1431 254L1507 246 M777 308Q809 300 824 287','#ffe8bca8',1.7);
    // Faixas de nuvens recortadas, em planos sucessivos.
    fill('M0 505C107 501 151 469 266 478S399 503 488 477 661 423 760 447 939 503 1009 475 1147 437 1210 453 1451 458 1600 412V1000H0Z', '#7a99902b');
    fill('M0 607C131 571 197 635 325 606S567 551 663 570 866 631 956 607 1169 557 1297 565 1457 619 1600 580V1000H0Z', '#9eaea039');
    fill('M0 690C120 701 184 680 238 667S360 658 443 678 591 726 715 686 791 644 900 653 1115 646 1218 623 1471 661 1600 643V1000H0Z', '#c1c4a74d');
    fill('M0 783C182 811 241 747 334 748S528 795 587 765 819 711 921 738 1052 777 1164 738 1463 743 1600 696V1000H0Z', '#8eab9c65');

    // As silhuetas distantes fazem a escala da ilha sem enquadrar o menu.
    fill('M1306 505 1353 490 1381 464 1406 469 1435 445 1471 456 1491 450 1526 477 1570 484 1600 501 1569 530 1512 538 1478 578 1449 562 1420 569 1376 544 1342 535Z', '#416766');
    fill('M1306 505 1353 490 1381 464 1406 469 1435 445 1471 456 1491 450 1526 477 1570 484 1600 501 1547 506 1522 496 1489 506 1450 501 1404 506 1354 512Z', '#789083');
    fill('M610 570 649 566 668 548 709 554 732 545 751 562 774 570 745 580 722 611 709 608 690 624 670 603 635 591Z', '#577c78');
    fill('M610 570 649 566 668 548 709 554 732 545 751 562 774 570 739 577 710 573 681 584 651 575Z', '#83988a');
    fill('M1504 692 1552 675 1600 655 1600 767 1571 748 1538 720Z', '#406567');

    // Perfil irregular da Clareira, com rocha escura e grama iluminada.
    ctx.save();
    ctx.translate(0, 109);
    ctx.scale(1, .81);
    const ridge = 'M706 646Q740 633 759 613L813 612 847 587Q889 593 926 559L973 556 1003 533 1056 534 1102 522 1137 530 1186 515 1242 532 1304 538 1353 565 1402 575 1427 604 1480 617 1514 636 1473 650 1430 657 1387 657 1353 669 1306 670 1261 664 1213 672 1171 674 1133 667 1088 682 1040 679 997 667 946 678 897 672 860 655 810 657 773 644 734 651Z';
    const rock = 'M706 646 759 613 848 587 926 559 1003 533 1102 522 1186 515 1304 538 1402 575 1480 617 1514 636 1471 661 1455 700 1421 702 1390 756 1354 759 1327 812 1286 827 1266 866 1224 878 1190 914 1140 894 1113 859 1061 866 1031 842 992 839 971 797 935 793 917 747 871 745 843 713 810 709 777 676 751 681Z';
    fill(rock, '#233f44');
    ctx.save();
    ctx.clip(new Path2D(rock));
    fill('M738 649 818 634 876 659 859 731 811 707 773 669Z M888 643 938 631 1004 665 974 800 932 795 906 723Z M1018 654 1080 638 1104 679 1083 858 1048 849 1016 811 1035 759Z M1172 638 1243 638 1280 663 1272 728 1224 878 1190 914 1176 860 1197 757Z M1380 634 1464 636 1471 666 1432 703 1407 711 1403 746 1350 772 1366 717Z', '#345257');
    fill('M984 654 1022 649 1042 678 1020 732 1037 759 1008 831 991 840 967 792Z M1110 649 1160 630 1180 679 1182 759 1150 797 1140 894 1109 857 1093 808 1109 743Z M1285 654 1317 655 1352 671 1328 752 1333 798 1273 858 1291 776 1277 729Z', '#466466');
    fill('M741 653 792 641 831 660 879 664 900 682 947 682 974 688 1037 686 1082 698 1134 682 1181 686 1229 676 1272 685 1335 685 1364 672 1425 671 1484 649 1505 645 1517 605 706 571Z', '#718674');
    ctx.restore();
    fill(ridge, '#658260');
    stroke(ridge, '#2a4948', 2.6);
    fill('M719 644 769 619 821 616 846 594 884 598 931 565 977 561 1004 538 1054 539 1105 528 1137 535 1185 522 1240 538 1302 545 1349 573 1399 581 1427 611 1482 625 1502 635 1474 638 1437 633 1405 637 1357 626 1319 634 1276 625 1230 638 1171 627 1118 639 1062 632 1024 641 976 622 934 632 895 630 866 640 804 637 764 638Z', '#8b9d6c');
    fill('M955 615Q1061 557 1151 566Q1253 563 1338 604L1329 617Q1250 590 1153 590Q1045 584 977 629Z', '#b0a680');

    // Marcas pequenas de vegetação acompanham o topo da rocha.
    ctx.save();
    ctx.clip(new Path2D(ridge));
    for (let i = 0; i < 191; i++) {
      const x = 720 + random() * 780;
      const y = 520 + random() * 152;
      const size = .7 + random() * 3.5;
      ctx.fillStyle = i % 9 === 0 ? '#dac994' : i % 3 === 0 ? '#516d53' : '#9caf79';
      ctx.beginPath();
      ctx.ellipse(x, y, size, size * .43, -.14, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Far grove, landing pier and stone trail.
    for(const x of [963,995,1032,1194,1227,1260]) {
      drawSmallTree(ctx,x,553+Math.sin(x)*9,{time:1,fruitSeed:x},{scale:.82+random()*.39,shadow:true});
    }
    fill('M922 616L997 589 1085 586 1118 595 1135 612 1060 618 986 608Z','#b09a6a');
    for(let i=0;i<11;i++){
      ctx.beginPath();ctx.ellipse(959+i*15,604-6*Math.sin(i*.53),6+random()*4,3,0,0,Math.PI*2);
      ctx.fillStyle=i%3?'#daca9c':'#d3b481';ctx.fill();
    }
    drawBigTree(ctx, 918, 595, { time: 1, fruitSeed: 4 }, { scale: 1.21, shadow: false });
    drawSmallTree(ctx, 871, 617, { time: 2, fruitSeed: 9 }, { scale: .83, shadow: false });
    drawBigTree(ctx, 1300, 599, { time: 1, fruitSeed: 6 }, { scale: 1.28, shadow: false });
    drawSmallTree(ctx, 1344, 615, { time: 2, fruitSeed: 7 }, { scale: .89, shadow: false });
    drawSmallTree(ctx, 1378, 635, { time: 2, fruitSeed: 8 }, { scale: .64, shadow: false });
    drawWarehouse(ctx, 1123, 602, { active: 1 }, { art: 'classic', scale: 1.48, shadow: false });

    // A água cruza o capim e desce em fitas ao lado das faces da rocha.
    fill('M1264 567 Q1272 580 1253 601 T1251 634 Q1254 650 1244 669L1225 673 Q1240 656 1238 634 Q1234 613 1246 597T1264 567Z', '#a8c9ad');
    fill('M1225 672Q1226 720 1215 768T1197 844L1180 921Q1208 915 1223 926L1226 834 1241 766 1244 669Z', '#75a5a0');
    fill('M1231 673 1235 671Q1238 738 1219 794T1203 907L1193 921Q1205 851 1205 832T1219 766Q1231 704 1231 673Z', '#c6dac0');
    stroke('M1240 688Q1239 748 1225 787 M1217 843l-9 55', '#e2e2c483', 3);
    ctx.restore();

    // The balloon flies on its own layer. Opening the menu never needs a world canvas.
    const ship = document.createElement('canvas');
    ship.width = 510;ship.height = 320;
    const flight = ship.getContext('2d');
    flight.translate(282,196);
    flight.rotate(-.045);
    flight.scale(3.33,3.33);
    paintAirship(flight,2.1);
    for(let i=0;i<36;i++) {
      const x = 801 + random()*625;
      const y = 644 + 7*Math.sin(x*.037) + random()*10;
      if(x>1215 && x<1255) continue;
      const len = 16+random()*66;
      ctx.lineWidth = 1.2+random()*2;ctx.strokeStyle='#354d3d';
      ctx.beginPath();ctx.moveTo(x,y-13);
      ctx.bezierCurveTo(x-7,y+5,x+10,y+len*.42,x-3,y+len);ctx.stroke();
      ctx.fillStyle=i%2?'#7e995a':'#557750';
      for(let j=0;j<5;j++) {
        ctx.beginPath();ctx.ellipse(x+(j%2?4:-3),y+len*j*.2,6,3,j%2?-.75:.74,0,Math.PI*2);ctx.fill();
      }
    }
    for(let i=0;i<23;i++){
      ctx.fillStyle='#dde4c66e';
      ctx.beginPath();ctx.ellipse(1200+random()*60-30,754+random()*35,1+random()*2.2,3+random()*2, .2,0,Math.PI*2);ctx.fill();
    }

    stroke('M864 354q9-7 18 1 8-10 18-8m-53 23q6-5 11 0 6-6 13-5m65-37q6-5 14 0 6-7 11-6', '#e8cf9f9c', 2.5);

    fill('M0 892C163 826 288 920 427 882S560 823 691 858 828 911 910 887 1032 882 1111 906 1199 924 1261 899 1438 856 1600 901V1000H0Z', '#819c9274');
    fill('M0 932C158 894 212 968 355 945S514 900 618 927 743 979 864 959 969 951 1055 963 1165 970 1253 955 1433 931 1600 959V1000H0Z', '#b1ba9e37');
    stroke('M870 934Q984 903 1080 941T1256 930Q1339 906 1417 925', '#d3ccad4f', 2.1);

    // Grão fixo para a impressão fosca da capa, longe do custo de renderização em jogo.
    for (let i = 0; i < 29000; i++) {
      const x = random() * 1600;
      const y = random() * 1000;
      ctx.fillStyle = i % 3 === 0 ? '#131e2850' : '#e5d5a433';
      ctx.fillRect(x, y, 1.4, 1);
    }

    const mobile = document.createElement('canvas');
    mobile.width = 900;
    mobile.height = 1420;
    const mobileCtx = mobile.getContext('2d');
    mobileCtx.drawImage(scene, 696, 68, 900, 920, 0, 0, 900, 920);
    mobileCtx.globalCompositeOperation = 'destination-in';
    const fade = mobileCtx.createLinearGradient(0, 754, 0, 920);
    fade.addColorStop(0, '#000');
    fade.addColorStop(1, '#0000');
    mobileCtx.fillStyle = fade;
    mobileCtx.fillRect(0, 0, 900, 920);
    mobileCtx.globalCompositeOperation = 'destination-over';
    const base = mobileCtx.createLinearGradient(0, 0, 0, 1420);
    base.addColorStop(0, '#29525d');
    base.addColorStop(.62, '#6e8e83');
    base.addColorStop(1, '#173b43');
    mobileCtx.fillStyle = base;
    mobileCtx.fillRect(0, 0, 900, 1420);

    return [scene.toDataURL('image/webp', .92), mobile.toDataURL('image/webp', .91),ship.toDataURL('image/webp',.96)];
  });

  for (const [index, filename] of ['title-valley.webp', 'title-valley-mobile.webp','title-airship.webp'].entries()) {
    const data = covers[index].match(/^data:image\/webp;base64,(.+)$/)?.[1];
    if (!data) throw new Error('O navegador não gerou uma imagem WebP.');
    await writeFile(new URL(`../src/ui/assets/${filename}`, import.meta.url), Buffer.from(data, 'base64'));
  }
} finally {
  await browser.close();
}
