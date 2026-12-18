//! Minimal C ABI around the MIT `sstv` crate, for fully buffered browser decode
//! and encode. No wfweb code is used.

use std::cell::RefCell;
use std::slice;

use sstv::modes::ALL;
use sstv::{Decoder, Encoder, RgbPixel, Synthesizer};

thread_local! {
    static TX: RefCell<Vec<i16>> = const { RefCell::new(Vec::new()) };
    static RX: RefCell<Vec<u8>> = const { RefCell::new(Vec::new()) };
    static RX_MODE: RefCell<usize> = const { RefCell::new(0) };
    static RX_W: RefCell<usize> = const { RefCell::new(0) };
    static RX_H: RefCell<usize> = const { RefCell::new(0) };
    static RX_COMPLETE: RefCell<bool> = const { RefCell::new(false) };
}

fn mode_by_id(id: i32) -> Option<sstv::Mode> {
    usize::try_from(id).ok().and_then(|i| ALL.get(i).copied())
}

#[no_mangle]
pub extern "C" fn sstv_alloc(n: usize) -> *mut u8 {
    if n == 0 { return std::ptr::null_mut(); }
    let mut v = Vec::<u8>::with_capacity(n);
    let p = v.as_mut_ptr();
    std::mem::forget(v);
    p
}

#[no_mangle]
pub unsafe extern "C" fn sstv_free(ptr: *mut u8, n: usize) {
    if !ptr.is_null() && n > 0 {
        drop(Vec::from_raw_parts(ptr, 0, n));
    }
}

#[no_mangle]
pub extern "C" fn sstv_mode_count() -> i32 { ALL.len() as i32 }

#[no_mangle]
pub extern "C" fn sstv_mode_width(id: i32) -> u32 {
    mode_by_id(id).map_or(0, |m| m.resolution().0)
}

#[no_mangle]
pub extern "C" fn sstv_mode_height(id: i32) -> u32 {
    mode_by_id(id).map_or(0, |m| m.resolution().1)
}

#[no_mangle]
pub unsafe extern "C" fn sstv_mode_name(id: i32, out: *mut u8, cap: usize) -> usize {
    let Some(mode) = mode_by_id(id) else { return 0 };
    let name = format!("{mode:?}");
    let bytes = name.as_bytes();
    let n = bytes.len().min(cap);
    if n > 0 && !out.is_null() {
        std::ptr::copy_nonoverlapping(bytes.as_ptr(), out, n);
    }
    n
}

#[no_mangle]
pub extern "C" fn sstv_mode_vis(id: i32) -> i32 {
    mode_by_id(id).map_or(-1, |m| i32::from(u8::from(m.vis_code())))
}

#[no_mangle]
pub extern "C" fn sstv_mode_header_samples(id: i32, rate: u32) -> u32 {
    let Some(mode) = mode_by_id(id) else { return 0 };
    let ns: u64 = mode.header_tones().map(|t| t.duration.ns()).sum();
    (ns * u64::from(rate) / 1_000_000_000) as u32
}

#[no_mangle]
pub unsafe extern "C" fn sstv_encode(id: i32, rgb_ptr: *const u8, rate: u32) -> i32 {
    let Some(mode) = mode_by_id(id) else { return -1 };
    let (w, h) = mode.resolution();
    let n = (w as usize) * (h as usize);
    if rgb_ptr.is_null() { return -1; }
    let bytes = slice::from_raw_parts(rgb_ptr, n * 3);
    let pixels: Vec<RgbPixel> = (0..n)
        .map(|i| RgbPixel::new(bytes[i * 3], bytes[i * 3 + 1], bytes[i * 3 + 2]))
        .collect();
    let Ok(encoder) = Encoder::new(mode, pixels.into_iter()) else { return -1 };
    let samples: Vec<i16> = Synthesizer::new(encoder, rate).collect();
    let len = samples.len();
    TX.with(|tx| *tx.borrow_mut() = samples);
    len as i32
}

#[no_mangle]
pub extern "C" fn sstv_tx_ptr() -> *const i16 {
    TX.with(|tx| tx.borrow().as_ptr())
}

#[no_mangle]
pub unsafe extern "C" fn sstv_decode(ptr: *const i16, len: usize, rate: u32) -> i32 {
    if ptr.is_null() || len == 0 { return 0; }
    let samples = slice::from_raw_parts(ptr, len).to_vec();
    let Some(image) = Decoder::new(samples.into_iter(), rate).decode() else { return 0 };
    let mode = image.mode();
    let mut rgb = Vec::with_capacity(image.width() * image.height() * 3);
    for p in image.pixels() {
        rgb.extend_from_slice(&[p.red(), p.green(), p.blue()]);
    }
    RX_MODE.with(|m| *m.borrow_mut() = ALL.iter().position(|x| *x == mode).unwrap_or(0));
    RX_W.with(|v| *v.borrow_mut() = image.width());
    RX_H.with(|v| *v.borrow_mut() = image.height());
    RX_COMPLETE.with(|v| *v.borrow_mut() = image.complete());
    RX.with(|r| *r.borrow_mut() = rgb);
    1
}

#[no_mangle]
pub extern "C" fn sstv_rx_ptr() -> *const u8 { RX.with(|r| r.borrow().as_ptr()) }
#[no_mangle]
pub extern "C" fn sstv_rx_len() -> usize { RX.with(|r| r.borrow().len()) }
#[no_mangle]
pub extern "C" fn sstv_rx_width() -> u32 { RX_W.with(|v| *v.borrow() as u32) }
#[no_mangle]
pub extern "C" fn sstv_rx_height() -> u32 { RX_H.with(|v| *v.borrow() as u32) }
#[no_mangle]
pub extern "C" fn sstv_rx_mode() -> i32 { RX_MODE.with(|v| *v.borrow() as i32) }
#[no_mangle]
pub extern "C" fn sstv_rx_complete() -> i32 { RX_COMPLETE.with(|v| if *v.borrow() { 1 } else { 0 }) }
