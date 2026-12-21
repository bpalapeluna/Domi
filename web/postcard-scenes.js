/** Original message backgrounds. Keep the caption area clear on each drawing. */
D.postcardScenes = {
  park({sky,cloud,ridge,lawn,blossom,rocco,oval,rect,shine,cream}) {
    sky('#81d2ff','#98dfff','#b3ecff','#fff1ca');
    cloud(25,24);cloud(86,21);ridge(37,6,'#80b8d6');ridge(42,6,'#69b497',22);
    rect(0,43,120,8,'#69cddd');
    for(let j=0;j<18;j++) rect(j*7,45+j%4,j%4+2,1,'#c9fffe');
    lawn(51);blossom(4,53);blossom(118,55);
    oval(57,59,18,2,'#4b9056');rocco(6,1,41,29);
    oval(83,56,5,5,'#db4961');oval(82,55,4,4,'#ff7959');rect(80,53,3,2,cream);
    shine(75,43);shine(34,31);
  },
  nap({sky,moon,stars,rect,box,rocco,oval,cream,shine}) {
    sky('#282558','#403779','#595092','#bb8ab6');
    stars('#ffe7a0');moon(20,24,10,cream);
    for(let x=0;x<120;x+=8) {
      const y=33+x%11;
      rect(x,y,8,20,'#292552');
      for(let i=0;i<3;i++) rect(x+2+i%2*3,y+3+i*3,2,2,'#f6b571');
    }
    rect(0,49,120,19,'#66528b');rect(0,49,120,2,'#9274bb');
    box(24,43,72,19,'#8f528b',4);box(25,42,70,16,'#f6a1ba',4);
    oval(59,55,33,8,'#cf6899');oval(59,53,33,7,'#ffbbc6');
    for(let x=31;x<90;x+=10) shine(x,54);
    rocco(3,1,43,22);
    rect(106,35,2,21,'#e79f7c');rect(101,55,12,2,'#ffcd84');
    for(let i=0;i<11;i++) rect(101-i/3,31+i,12+i*.65,1,i<9?'#ffe094':'#eb896a');
    shine(93,34);
  },
  mail({sky,cloud,lawn,ridge,oval,rect,box,rocco,heart,ink,cream}) {
    sky('#ffafb0','#ffc2ac','#ffddb3','#fff2ca');cloud(10,19);cloud(92,26);
    ridge(40,8,'#e88b90');ridge(45,7,'#bb7591',40);lawn(50);
    oval(68,58,28,2,'#578b54');rect(81,37,4,21,'#824454');rect(82,37,2,21,'#cb7759');
    box(68,25,30,18,ink,4);box(69,26,28,16,'#db405c',3);box(70,26,25,7,'#ff7e79');
    box(68,25,14,18,ink,4);box(69,27,12,15,'#fe636a',3);rect(71,32,8,2,ink);
    rect(88,18,2,17,ink);rect(90,18,7,5,'#bb2a58');rect(88,33,3,3,cream);
    rect(25,51,22,5,'#538a51');rocco(1,3,31,27);heart(21,24,'#fe426b');heart(13,33);
  },
  snack({gingham,rect,oval,rocco,box,cream,ink,shine}) {
    gingham('#b1e1d6','#a7d8ce','#9acfbd');
    rect(0,40,120,28,'#f4ae74');rect(0,41,120,2,'#ffe3a5');
    for(let i=0;i<5;i++) rect(0,45+i*5,120,1,'#da8a63');
    oval(55,56,47,8,cream);oval(55,56,43,6,'#ffb39d');
    rocco(7,1,35,23);
    box(78,27,23,25,ink,3);box(79,28,21,23,'#ffe1b1');
    for(let i=0;i<5;i++) {
      const x=84+i%2*9,y=46-i*3;
      oval(x,y,4,4,'#a95b41');oval(x,y-1,4,3,'#df9148');rect(x-2,y-2,2,1,ink);rect(x+1,y,1,1,ink);
    }
    box(76,24,27,6,ink);rect(77,25,25,4,'#df5251');rect(80,25,13,1,'#ffb778');
    rect(80,31,2,9,cream);shine(21,30);shine(68,20);
  },
  hug({sky,cloud,rect,line,envelope,heart,shine,cream}) {
    sky('#77bde7','#8cd5f2','#9ae1fa','#bdecfa','#ffe1c5');
    for(const [x,y] of [[0,23],[102,26],[19,55],[79,60],[-6,61],[108,52]]) cloud(x,y);
    for(const sign of [-1,1]) {
      for(let j=0;j<3;j++) {
        const x=60+sign*(41-j*4),y=22+j*9;
        line(x,y+2,60+sign*15,36+j*4,'#6fa0cf',5);
        line(x,y,60+sign*15,34+j*4,cream,5);
      }
    }
    envelope(44,28);heart(35,20);heart(81,18);shine(23,43);shine(92,46);
    rect(8,35,10,1,cream);rect(5,38,9,1,cream);
  },
  bouquet({sky,rect,line,heart,shine,cream}) {
    sky('#ffe3bf');heart(18,29);heart(94,27);shine(28,22,'#ff865d');shine(90,43,'#ff865d');
    for(const [x,y,c] of [[31,33,'#f15b6b'],[80,29,'#c471a8'],[44,24,'#ff963c'],[68,20,'#ff6374'],[57,26,'#df4975'],[71,35,'#ff9c45'],[45,36,'#e07798']]) {
      line(x+5,y+8,59,61,'#387759',2);line(x+5,y+15,x,y+11,'#5b9a56',3);
      for(let i=0;i<10;i++) rect(x+Math.abs(i-5)*.4,y+i,11-Math.abs(i-5),1,c);
      rect(x+1,y-2,2,6,c);rect(x+8,y-2,2,6,c);rect(x+3,y+3,2,4,'#ffbc97');
    }
    for(let i=0;i<22;i++) {
      rect(37+i,46+i,46-i*2,1,i%2?'#d89562':'#e4a76c');
      rect(49+i*.6,48+i,28-i,1,i<11?cream:'#fff1d3');
    }
    heart(49,54,'#da4557',2);heart(59,54,'#f45862',2);rect(56,57,7,6,'#b63a55');
  },
  meteor({sky,stars,rect,ridge,water,line,shine,pine,cream}) {
    sky('#262450','#37326b','#4a4284','#7e5da7','#f99192');
    stars('#ffd698');
    for(const [x,y] of [[28,30],[49,36],[79,31]]) {
      line(x,y,x+27,y-13,'#a47cb4');line(x,y,x+12,y-6,'#fed0b2');shine(x,y,cream);
    }
    ridge(42,9,'#955d91',20);ridge(47,7,'#53396e',0);
    water(48,'#463d82','#6857a1','#ffa7a0');
    for(let i=0;i<17;i++) pine(i<9?i*4:119-(i-9)*4,68,22+i%4*3,'#25234f','#282654');
    rect(58,49,5,1,cream);
  },
  paw({gingham,oval,line,rocco,tile,shine,ink,cream}) {
    gingham('#ffe6a8','#ffdb91','#ffd27e');
    oval(39,57,19,3,'#efae69');rocco(1,1,23,26);
    tile(65,26,[
      '.....kk..kk.....','....kppkkppk....','....khpkkhpk....','....kppkkppk....',
      '.kk..kk..kk..kk.','kppk........kppk','khpk..kkkk..khpk','kppk.kppppk.kppk',
      '.kk.kphhpppk.kk.','...kphppppppk...','..kppppppppppk..','..kppppppppppk..',
      '..kppppkkppppk..','...kkkk..kkkk...',
    ],{k:ink,p:'#f37569',h:cream},2);
    for(const [x,y,a,b] of [[55,23,60,28],[60,18,63,23],[54,31,59,33],[99,24,104,19],[102,30,109,29]])
      line(x,y,a,b,'#e66a3d',2);
    shine(14,33,cream);shine(60,49,cream);shine(104,48,cream);
  },
  harbor({sky,rect,oval,water,line,ridge,cream,ink}) {
    sky('#49487e','#75588a','#bb6986','#ff9986','#ffbb82','#ffd68c');
    oval(79,40,12,12,cream);ridge(45,3,'#bd6170');water(45,'#56508b','#9472a0','#ffb680',79);
    for(let i=0;i<13;i++) rect(1,47+i,31-i*2,1,'#342e5a');
    rect(0,43,25,6,'#523352');rect(5,40,18,6,'#513154');
    for(let i=0;i<25;i++) rect(11-i*.09,18+i,8+i*.19,1,Math.floor(i/5)%2?'#ff7169':cream);
    rect(10,16,10,3,ink);rect(12,12,6,4,'#fff1aa');rect(11,12,1,4,ink);rect(18,12,1,4,ink);
    for(let i=0;i<6;i++) rect(15-i,6+i,i*2+1,1,ink);
    rect(14,34,2,4,ink);rect(14,24,2,4,ink);
    for(const x of [34,45,97]) {
      const y=26+x%6;
      line(x-3,y-2,x,y,ink);line(x,y,x+3,y-2,ink);
    }
    rect(93,48,15,2,ink);rect(95,50,11,2,ink);
    for(let i=0;i<10;i++) rect(101-i*.75,36+i,1+i*.75,1,cream);
  },
  calendar({gingham,box,rect,oval,line,heart,cream,ink}) {
    gingham('#98ceab','#85c2aa','#77b4a4');
    box(14,8,94,58,'#428479',4);box(12,6,96,57,ink,4);
    box(14,7,92,54,'#e8b9a3',3);box(14,7,92,51,cream,3);
    box(14,7,92,9,'#eb5c66');rect(14,14,92,2,'#b4375a');
    for(let x=22;x<103;x+=15) {
      oval(x,11,2,2,ink);box(x-1,3,3,9,ink,1);rect(x,4,1,6,cream);
    }
    for(let x=20;x<104;x+=4) rect(x,37,2,1,'#e3bc95');
    heart(19,44);heart(93,44);
    line(99,52,111,26,ink,6);line(100,52,112,26,'#efa34e',4);
    line(101,52,113,26,'#ffda6f',2);rect(111,25,6,4,'#dc5663');rect(99,56,2,3,ink);
  },
  battery({sky,box,line,rect,shine,cream}) {
    sky('#2a484e');box(19,14,78,41,'#152e43',5);box(20,12,78,40,cream,4);
    box(23,15,72,34,'#4d9973',3);box(25,17,68,30,'#98e98f');
    rect(26,17,65,3,'#d7ffb0');box(98,23,6,18,cream,2);
    for(const [x,y] of [[11,18],[33,60],[104,49],[85,6]]) shine(x,y,'#ffe277');
    for(let i=0;i<6;i++) rect(10+i*3,54-i*6,2,4,'#71a494');
    line(14,51,9,43,'#7ae594',3);line(17,46,22,42,'#b3ef73',3);
    for(let y=0;y<12;y++) rect(95-y*.7,42+y,5+y*.4,1,'#ffb148');
    for(let y=0;y<11;y++) rect(91+y*.05,53+y,10-y,1,'#ffe064');
  },
  reading({sky,rect,box,oval,ink,cream,line,shine}) {
    sky('#6d4559');box(11,18,98,46,ink);rect(13,20,94,42,'#6791ac');
    for(let j=0;j<46;j++) {
      const x=15+(j*23)%90, y=20+j%29;
      line(x,y,x-2,y+4,'#90bad0');
    }
    rect(56,20,4,35,ink);rect(13,33,94,3,ink);
    rect(0,52,120,16,'#b3664d');rect(0,53,120,2,'#db8c56');
    for(let j=0;j<3;j++) {
      const x=16+j*4,y=49-j*8;
      box(x,y,39,8,ink);rect(x+1,y+1,37,6,['#53997c','#e4a552','#c96152'][j]);
      rect(x+6,y+2,29,4,cream);rect(x+9,y+3,23,1,'#e1ba8c');
    }
    oval(85,56,19,3,'#77454a');oval(85,55,17,2,'#ffc97f');
    oval(95,45,6,6,cream);oval(95,45,4,4,'#6791ac');
    box(73,39,22,16,cream,4);oval(84,39,11,3,cream);oval(84,39,9,2,'#894634');
    rect(81,45,6,4,'#ec6b60');rect(83,49,2,1,'#ec6b60');
    for(let i=0;i<11;i++) rect(84+2*Math.sin(i*.5),25+i,2,1,cream);
    shine(66,27);
  },
  cake({sky,bunting,box,oval,rect,cream,ink}) {
    sky('#ffd2bb');bunting();rect(0,55,120,13,'#ef8a90');
    for(let i=0;i<48;i++) rect((i*29)%120,25+(i*17)%29,2,3,['#e75c73','#63b9ac','#fca84e',cream][i%4]);
    oval(60,58,36,6,'#bf536f');oval(60,56,36,6,cream);
    box(34,37,52,21,ink,3);rect(35,39,50,17,'#e49562');
    rect(35,47,50,4,cream);rect(35,47,50,2,'#f5707c');
    box(34,35,52,7,'#fff1c9');rect(34,36,52,3,'#ff9b9d');
    for(let i=0;i<7;i++) oval(39+i*7,41,3,3-i%2,cream);
    for(let x=44;x<=76;x+=16) {
      rect(x-2,28,5,8,'#689bcc');rect(x-1,29,2,6,'#a1e9ed');
      oval(x,25,2,3,'#fa7336');rect(x-1,25,3,2,'#ffdf58');
    }
  },
  disco({sky,line,rect,oval,shine,cream,ink}) {
    sky('#43285d','#58316b','#7b457f','#a04787');
    for(const sign of [-1,1]) {
      for(let j=0;j<8;j++) line(60+sign*(50+j),0,60+sign*(14+j*3),52,'#874eac',2);
      for(let j=0;j<5;j++) shine(60+sign*(26+j*6),18+j*13%29,cream);
    }
    rect(0,51,120,17,ink);
    for(let i=0;i<4;i++) {
      const w=8+i*4;
      for(let j=-8;j<8;j++) rect(60+j*w,52+i*4,w-1,3,['#f27eb8','#7b5aaf','#77d3db','#ed876e'][(j+i+8)%4]);
    }
    rect(59,16,2,6,'#ffcfea');
    oval(60,34,16,16,ink);oval(60,34,15,15,'#78569d');
    for(let y=-4;y<=4;y++) for(let x=-4;x<=4;x++) {
      if(x*x+y*y<=12) rect(59+x*4,33+y*4,3,3,['#a188f1','#95e0ef','#fdc6df',cream][(x*7+y*y+16)%4]);
    }
    shine(50,24);shine(72,39);
  },
  cabin({sky,stars,rect,moon,oval,pine,line,cream,ink}) {
    sky('#2d436b','#3e5889','#54749c','#7e9cc0');stars();
    moon(14,23,6,cream);
    for(let i=0;i<15;i++) pine(i*9,56,18+i%5*3,'#235260','#9ec9df');
    rect(0,54,120,14,'#bfdded');oval(23,60,40,5,'#eef3e6');oval(89,64,47,6,'#eef3e6');
    rect(42,39,37,19,'#9b4c41');rect(68,25,6,12,'#b85843');
    for(let y=0;y<15;y++) rect(60-y*1.5,25+y,y*3+1,1,'#d6664c');
    for(const sign of [-1,1]) {
      line(59,24,59+sign*23,39,ink,3);line(59,21,59+sign*23,36,cream,3);
      rect(56+sign*12,44,8,7,'#ffda77');rect(59+sign*12,44,1,7,ink);rect(56+sign*12,47,8,1,ink);
    }
    rect(56,44,8,14,'#552c42');rect(58,45,4,5,'#ffbd53');
    for(let i=0;i<46;i++) rect(i*53%120,17+i*7%49,2,2,cream);
  },
  tree({sky,stars,rect,dot,shine,cream}) {
    sky('#101628');stars('#8aa1c2',0);
    for(let i=0;i<230;i++) {
      const y=i*19%48;
      const x=60+Math.sin(i*2.1)*y*.47;
      dot(x,10+y,i%4?'#4eb88c':'#d4f6ac');
    }
    for(let i=0;i<59;i++) {
      const y=i*23%46;
      rect(60+Math.sin(y*.38)*y*.45,11+y,2,2,i%3?'#ffd883':'#fa5d6a');
    }
    shine(60,8,'#ffde78');shine(59,8,cream);
    for(const x of [43,53,62,72]) {
      rect(x,57,8,6,x%2?'#cc324b':'#3774ab');rect(x+3,57,2,6,'#ffcf59');
    }
  },
};
