import React from 'react';
import {Composition} from 'remotion';
import {Main, TOTAL} from './Main';
import {FmMain, FM_TOTAL} from './Fm';
import {Fm2, FM2_TOTAL} from './Fm2';
import {Fm3, FM3_TOTAL} from './Fm3';
import {Fm4, FM4_TOTAL} from './Fm4';
import {Cin, CIN_TOTAL} from './Cin';
export const Root: React.FC = () => (
  <>
    <Composition id="Main" component={Main} durationInFrames={TOTAL} fps={30} width={1080} height={1920} />
    <Composition id="FM" component={FmMain} durationInFrames={FM_TOTAL} fps={30} width={1080} height={1920} />
    <Composition id="FM2" component={Fm2} durationInFrames={FM2_TOTAL} fps={30} width={1080} height={1920} />
    <Composition id="FM3" component={Fm3} durationInFrames={FM3_TOTAL} fps={30} width={1080} height={1920} />
    <Composition id="FM4" component={Fm4} durationInFrames={FM4_TOTAL} fps={30} width={1080} height={1920} />
    <Composition id="CIN" component={Cin} durationInFrames={CIN_TOTAL} fps={30} width={1080} height={1920} />
  </>
);
