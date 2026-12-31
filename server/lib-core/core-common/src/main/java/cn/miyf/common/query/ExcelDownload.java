package cn.miyf.common.query;

import cn.miyf.common.BusinessException;
import cn.miyf.common.ErrorCode;
import com.alibaba.excel.EasyExcel;
import com.alibaba.excel.ExcelWriter;
import com.alibaba.excel.write.metadata.WriteSheet;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import java.util.function.Function;

/** 将游标或已授权的小型列表分批写入 XLSX，调用方负责关闭数据源。 */
public final class ExcelDownload {
    private static final int BATCH = 500;
    private static final int SHEET_ROWS = 1_000_000;

    private ExcelDownload() {
    }

    /**
     * 保留一批文本单元格，避免长整型编号失真或把用户内容当成公式。
     * 使用 EasyExcel 磁盘临时文件模式，工作簿结束时直接写入 HTTP 输出流。
     */
    public static <T> void write(HttpServletResponse response, String name, List<String> headers,
                                 Iterable<T> records, Function<T, List<String>> cells) throws IOException {
        if (headers.isEmpty() || headers.size() > 64) {
            throw new BusinessException(ErrorCode.BAD_REQUEST, "请选择有效的导出列");
        }
        response.setContentType("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
        response.setHeader(HttpHeaders.CACHE_CONTROL, "no-store");
        response.setHeader("X-Accel-Buffering", "no");
        response.setHeader(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.attachment()
                .filename(name + ".xlsx", StandardCharsets.UTF_8).build().toString());
        List<List<String>> batch = new ArrayList<>(BATCH);
        try (ExcelWriter writer = EasyExcel.write(response.getOutputStream())
                .autoCloseStream(false).inMemory(false).useDefaultStyle(false)
                .head(headers.stream().map(List::of).toList()).build()) {
            int number = 0;
            int count = 0;
            WriteSheet sheet = EasyExcel.writerSheet(number, "数据1").build();
            for (T record : records) {
                List<String> row = cells.apply(record);
                if (row == null) continue;
                if (count == SHEET_ROWS) {
                    number++;
                    sheet = EasyExcel.writerSheet(number, "数据" + (number + 1)).build();
                    count = 0;
                }
                batch.add(row.stream().map(value -> Objects.toString(value, ""))
                        .map(value -> value.length() > 32767 ? value.substring(0, 32767) : value).toList());
                count++;
                if (batch.size() == BATCH) {
                    writer.write(batch, sheet);
                    batch.clear();
                }
            }
            if (!batch.isEmpty() || count == 0) writer.write(batch, sheet);
        }
    }
}
