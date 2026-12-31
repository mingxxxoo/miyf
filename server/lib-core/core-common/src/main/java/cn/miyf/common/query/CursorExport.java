package cn.miyf.common.query;

import cn.miyf.common.BusinessException;
import cn.miyf.common.ErrorCode;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.apache.ibatis.cursor.Cursor;
import org.apache.ibatis.session.SqlSession;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.io.IOException;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.function.BiFunction;

/** 共享分页条件的全量导出。单条查询在只读事务中使用 PostgreSQL 前向游标，不查总数或逐页跳过记录。 */
@Service
@RequiredArgsConstructor
public class CursorExport {
    private final SqlSession session;

    /**
     * Mapper 和可导出列由业务层指定，只允许客户端选择其中的子集。
     * exportRows 必须设置正数 fetchSize 和 FORWARD_ONLY，事务结束前关闭游标。
     */
    @Transactional(readOnly = true)
    public void write(HttpServletResponse response, Class<?> mapper, AbstractCondition condition, String title,
                      List<String> fields, List<String> requested, BiFunction<String, String, String> format)
            throws IOException {
        List<Long> ids = condition.getSelectedIds();
        if (ids != null && (ids.size() > 10000 || ids.stream().anyMatch(id -> id == null || id <= 0))) {
            throw new BusinessException(ErrorCode.BAD_REQUEST, "选择记录无效，超过一万条请按筛选条件导出");
        }
        List<String> columns = requested == null ? fields : requested.stream().distinct().toList();
        if (columns.isEmpty() || !fields.containsAll(columns)) {
            throw new BusinessException(ErrorCode.BAD_REQUEST, "无效的导出字段");
        }
        try (Cursor<Map<String, Object>> rows = session.selectCursor(mapper.getName() + ".exportRows", condition)) {
            ExcelDownload.write(response, title, columns, rows, row -> columns.stream()
                    .map(key -> format.apply(key, Objects.toString(row.get(key), ""))).toList());
        }
    }
}
