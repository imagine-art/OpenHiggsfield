// Adapted from Augani/openreel-video ed150e8900a6b75713d4fd57418ea132e1a0a888
// packages/core/src/interchange/xmeml.ts. MIT, see vendor/openreel.LICENSE.txt.
// A portable package has no absolute paths. Each stacked still has its own track.
import { XmlWriter } from './vendor/xml.ts';
export function timeline(files: string[], width: number, height: number, seconds: number) {
  const w = new XmlWriter();
  const frames = 30 * seconds;
  function rate() {
    w.open('rate').leaf('timebase',30).leaf('ntsc','FALSE').close('rate');
  }
  function image() {
    w.open('samplecharacteristics');
    rate();
    w.leaf('width',width).leaf('height',height).leaf('anamorphic','FALSE');
    w.leaf('pixelaspectratio','square').leaf('fielddominance','none').close('samplecharacteristics');
  }
  function timecode() {
    w.open('timecode');
    rate();
    w.leaf('string','00:00:00:00').leaf('frame',0).leaf('displayformat','NDF').close('timecode');
  }
  w.open('xmeml',{version:5}).open('sequence',{id:'sequence-1'});
  w.leaf('name','Studio artwork').leaf('duration',frames);
  rate(); timecode();
  w.open('media').open('video').open('format');
  image();
  w.close('format');
  files.forEach((name,i)=>{
    const id = 'file-' + (i+1);
    w.open('track').open('clipitem',{id:'clipitem-v'+(i+1)+'-1'});
    w.leaf('masterclipid','masterclip-'+id).leaf('name',name).leaf('enabled','TRUE');
    w.leaf('duration',frames); rate();
    w.leaf('start',0).leaf('end',frames).leaf('in',0).leaf('out',frames).leaf('stillframe','TRUE');
    w.leaf('alphatype',i ? 'straight' : 'none');
    w.open('file',{id}).leaf('name',name).leaf('pathurl',encodeURIComponent(name)); rate();
    w.leaf('duration',frames); timecode();
    w.open('media').open('video').leaf('stillframe','TRUE');
    image();
    w.close('video').close('media').close('file').close('clipitem');
    w.leaf('enabled','TRUE').leaf('locked','FALSE').close('track');
  });
  w.close('video').close('media').close('sequence').close('xmeml');
  return w.toString(['<?xml version="1.0" encoding="UTF-8"?>','<!DOCTYPE xmeml>']);
}
